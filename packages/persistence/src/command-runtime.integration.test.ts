/**
 * Command runtime against PostgreSQL 18 (EP-14-005).
 * executeCommand runs as controlpyme_runtime inside TenantDbContext.
 * The harness login is a superuser, so the pool wrapper switches the session
 * user after BEGIN. Cleanup stays on the superuser connection.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { executeCommand, IdempotencyConflictError, type CommandSpec } from "./command-runtime.js";
import { resolveHarnessConnectionString } from "./connection.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("command runtime (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM system.outbox_message WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.query(`DELETE FROM system.idempotency_record WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.query(`DELETE FROM system.command_probe WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.query(`DELETE FROM audit.command_audit_event WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.end();
  });

  it("commits the fact, audit and outbox once, and replays the same key", async () => {
    const probeId = randomUUID();
    let calls = 0;
    const first = spec(workspaceA, { probeId, label: "alpha" });
    const run = () =>
      executeCommand(runtime, first, async (client, payload) => {
        calls += 1;
        const body = payload as { probeId: string; label: string };
        await client.query(
          `INSERT INTO system.command_probe (workspace_id, id, label) VALUES ($1, $2, $3)`,
          [first.workspaceId, body.probeId, body.label],
        );
        return { probeId: body.probeId, label: body.label };
      });

    const created = await run();
    const replayed = await run();
    expect(created).toEqual({
      replayed: false,
      commandId: first.commandId,
      result: { probeId, label: "alpha" },
    });
    expect(replayed).toEqual({ ...created, replayed: true });
    expect(calls).toBe(1);

    const counts = await countsFor(pool, workspaceA);
    expect(counts).toEqual({ probes: "1", audits: "1", outbox: "1", claims: "1" });

    const audit = await pool.query<{
      command_id: string;
      correlation_id: string;
      actor_id: string;
      action: string;
    }>(
      `SELECT command_id::text, correlation_id::text, actor_id, action
       FROM audit.command_audit_event WHERE workspace_id = $1`,
      [workspaceA],
    );
    expect(audit.rows[0]).toEqual({
      command_id: first.commandId,
      correlation_id: first.correlationId,
      actor_id: first.actorId,
      action: first.action,
    });
  });

  it("rejects the same key with a different payload and leaves the first commit", async () => {
    const probeId = randomUUID();
    const original = spec(workspaceA, { probeId, label: "kept" });
    await executeCommand(runtime, original, async (client, payload) => {
      const body = payload as { probeId: string; label: string };
      await client.query(
        `INSERT INTO system.command_probe (workspace_id, id, label) VALUES ($1, $2, $3)`,
        [original.workspaceId, body.probeId, body.label],
      );
      return { probeId: body.probeId, label: body.label };
    });

    await expect(
      executeCommand(
        runtime,
        {
          ...original,
          commandId: randomUUID(),
          payload: { probeId: randomUUID(), label: "other" },
        },
        async () => {
          throw new Error("handler must not run");
        },
      ),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);

    const label = await pool.query<{ label: string }>(
      `SELECT label FROM system.command_probe WHERE workspace_id = $1 AND id = $2`,
      [workspaceA, probeId],
    );
    expect(label.rows.map((row) => row.label)).toEqual(["kept"]);
  });

  it("rolls back the claim, audit and outbox when the handler fails", async () => {
    const failing = spec(workspaceA, { probeId: randomUUID(), label: "nope" });
    await expect(
      executeCommand(runtime, failing, async (client) => {
        await client.query(
          `INSERT INTO system.command_probe (workspace_id, id, label) VALUES ($1, $2, 'nope')`,
          [failing.workspaceId, (failing.payload as { probeId: string }).probeId],
        );
        throw new Error("domain rejected");
      }),
    ).rejects.toThrow(/domain rejected/);

    const rows = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM system.idempotency_record
       WHERE workspace_id = $1 AND idempotency_key = $2`,
      [workspaceA, failing.idempotencyKey],
    );
    expect(rows.rows[0]?.count).toBe("0");
    const audit = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM audit.command_audit_event WHERE command_id = $1`,
      [failing.commandId],
    );
    expect(audit.rows[0]?.count).toBe("0");
    const outbox = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM system.outbox_message WHERE command_id = $1`,
      [failing.commandId],
    );
    expect(outbox.rows[0]?.count).toBe("0");
  });

  it("serializes two callers on one key into a single commit", async () => {
    const shared = spec(workspaceB, { probeId: randomUUID(), label: "once" });
    let calls = 0;
    const run = () =>
      executeCommand(runtime, shared, async (client, payload) => {
        calls += 1;
        const body = payload as { probeId: string; label: string };
        await client.query(
          `INSERT INTO system.command_probe (workspace_id, id, label) VALUES ($1, $2, $3)`,
          [shared.workspaceId, body.probeId, body.label],
        );
        return { probeId: body.probeId, label: body.label };
      });

    const [left, right] = await Promise.all([run(), run()]);
    expect(left.result).toEqual(right.result);
    expect([left.replayed, right.replayed].filter(Boolean)).toHaveLength(1);
    expect(calls).toBe(1);
    expect((await countsFor(pool, workspaceB)).probes).toBe("1");
  });

  it("hides another workspace and a connection with no setting from the runtime role", async () => {
    const client = await pool.connect();
    try {
      const visible = await asRuntime(client, workspaceA, async (query) => {
        const who = await query.query<{ session_user: string }>(`SELECT session_user`);
        const claims = await query.query(`SELECT 1 FROM system.idempotency_record`);
        const audits = await query.query(`SELECT 1 FROM audit.command_audit_event`);
        const outbox = await query.query(`SELECT 1 FROM system.outbox_message`);
        const probes = await query.query<{ workspace_id: string }>(
          `SELECT workspace_id::text FROM system.command_probe`,
        );
        return {
          sessionUser: who.rows[0]?.session_user,
          claims: claims.rowCount,
          audits: audits.rowCount,
          outbox: outbox.rowCount,
          workspaces: probes.rows.map((row) => row.workspace_id),
        };
      });
      expect(visible.sessionUser).toBe("controlpyme_runtime");
      expect(visible.claims ?? 0).toBeGreaterThan(0);
      expect(visible.audits).toBe(visible.claims);
      expect(visible.outbox).toBe(visible.claims);
      expect(new Set(visible.workspaces)).toEqual(new Set([workspaceA]));

      const hidden = await asRuntime(client, null, async (query) => {
        const claims = await query.query(`SELECT 1 FROM system.idempotency_record`);
        const audits = await query.query(`SELECT 1 FROM audit.command_audit_event`);
        const outbox = await query.query(`SELECT 1 FROM system.outbox_message`);
        const probes = await query.query(`SELECT 1 FROM system.command_probe`);
        return (
          (claims.rowCount ?? 0) +
          (audits.rowCount ?? 0) +
          (outbox.rowCount ?? 0) +
          (probes.rowCount ?? 0)
        );
      });
      expect(hidden).toBe(0);

      await expect(
        asRuntime(client, workspaceA, (query) =>
          query.query(
            `INSERT INTO system.command_probe (workspace_id, id, label) VALUES ($1, $2, 'smuggled')`,
            [workspaceB, randomUUID()],
          ),
        ),
      ).rejects.toThrow(/row-level security/i);
    } finally {
      client.release();
    }
  });
});

function spec(workspaceId: string, payload: { probeId: string; label: string }): CommandSpec {
  return {
    workspaceId,
    actorId: "actor-1",
    scope: "command_probe",
    idempotencyKey: `key-${payload.probeId}`,
    commandId: randomUUID(),
    correlationId: randomUUID(),
    action: "probe.record",
    subjectType: "command_probe",
    subjectId: payload.probeId,
    outboxType: "probe.recorded",
    payload,
  };
}

function runtimePool(pool: pg.Pool): pg.Pool {
  return {
    connect: async () => {
      const client = await pool.connect();
      const query = client.query.bind(client) as (...params: unknown[]) => Promise<pg.QueryResult>;
      const release = client.release.bind(client);
      client.query = ((...params: unknown[]) => {
        const first = params[0];
        const text =
          typeof first === "string"
            ? first
            : first !== null && typeof first === "object" && "text" in first
              ? String(first.text)
              : "";
        const callback = typeof params[params.length - 1] === "function";
        if (callback || !text.startsWith("BEGIN ISOLATION LEVEL")) {
          return query(...params);
        }
        return Promise.resolve(query(...params)).then(async (result) => {
          await query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
          return result;
        });
      }) as pg.PoolClient["query"];
      client.release = ((err?: Error | boolean) => {
        client.query = query as pg.PoolClient["query"];
        release(err);
      }) as pg.PoolClient["release"];
      return client;
    },
  } as unknown as pg.Pool;
}

async function asRuntime<T>(
  client: pg.PoolClient,
  workspaceId: string | null,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
    if (workspaceId !== null) {
      await client.query(`SELECT set_config('app.workspace_id', $1, true)`, [workspaceId]);
    }
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction is already aborted.
    }
    throw error;
  }
}

async function countsFor(
  pool: pg.Pool,
  workspaceId: string,
): Promise<{ probes: string; audits: string; outbox: string; claims: string }> {
  const result = await pool.query<{
    probes: string;
    audits: string;
    outbox: string;
    claims: string;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM system.command_probe WHERE workspace_id = $1)::text AS probes,
       (SELECT COUNT(*) FROM audit.command_audit_event WHERE workspace_id = $1)::text AS audits,
       (SELECT COUNT(*) FROM system.outbox_message WHERE workspace_id = $1)::text AS outbox,
       (SELECT COUNT(*) FROM system.idempotency_record WHERE workspace_id = $1)::text AS claims`,
    [workspaceId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    throw new Error("missing counts");
  }
  return row;
}
