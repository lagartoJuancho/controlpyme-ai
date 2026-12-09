import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  commandFingerprint,
  CommandInputError,
  executeCommand,
  IdempotencyConflictError,
  type CommandSpec,
} from "./command-runtime.js";

const harness = vi.hoisted(() => ({
  contexts: [] as Array<{ workspaceId: string; actorId?: string }>,
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
    seen: Array<{ text: string; values?: readonly unknown[] }>;
  } | null,
}));

vi.mock("./tenant-db-context.js", () => ({
  withTenantDbContext: async (
    _pool: unknown,
    options: { tenantContext: { workspaceId: string; actorId?: string } },
    fn: (client: NonNullable<(typeof harness)["client"]>) => Promise<unknown>,
  ) => {
    harness.contexts.push(options.tenantContext);
    if (harness.client === null) {
      throw new Error("missing scripted client");
    }
    return fn(harness.client);
  },
}));

const migration = readFileSync(
  new URL("../migrations/0007_command_runtime.sql", import.meta.url),
  "utf8",
);

const forcedTables = [
  '"audit"."command_audit_event"',
  '"system"."command_probe"',
  '"system"."idempotency_record"',
  '"system"."outbox_message"',
] as const;

function spec(overrides: Partial<CommandSpec> = {}): CommandSpec {
  return {
    workspaceId: "00000000-0000-4000-8000-000000000001",
    scope: "probe",
    idempotencyKey: "key-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    causationId: "00000000-0000-4000-8000-000000000013",
    actorId: "actor-1",
    action: "probe.record",
    subjectType: "command_probe",
    subjectId: "00000000-0000-4000-8000-000000000012",
    outboxType: "probe.recorded",
    payload: { label: "a" },
    ...overrides,
  };
}

type Script = { match: string; rowCount?: number | null; rows?: unknown[] };

function scripted(steps: Script[]) {
  const seen: Array<{ text: string; values?: readonly unknown[] }> = [];
  let index = 0;
  const client = {
    seen,
    query: async (text: string, values?: readonly unknown[]) => {
      const step = steps[index];
      index += 1;
      seen.push({ text, values });
      if (step === undefined || !text.includes(step.match)) {
        throw new Error(`unexpected SQL: ${text}`);
      }
      return { rowCount: step.rowCount === undefined ? 1 : step.rowCount, rows: step.rows ?? [] };
    },
  };
  harness.client = client;
  return client;
}

const pool = {} as pg.Pool;

describe("command fingerprint", () => {
  it("ignores object key order and rejects a non-JSON payload", () => {
    expect(commandFingerprint({ b: 1, a: { d: true, c: [1, 2] } })).toBe(
      commandFingerprint({ a: { c: [1, 2], d: true }, b: 1 }),
    );
    expect(commandFingerprint({ label: "a" })).not.toBe(commandFingerprint({ label: "b" }));
    expect(commandFingerprint(null)).toBe(createHash("sha256").update("null").digest("hex"));
    expect(commandFingerprint(false)).not.toBe(commandFingerprint(null));
    expect(() => commandFingerprint(undefined)).toThrow(CommandInputError);
    expect(() => commandFingerprint({ gone: undefined })).toThrow(CommandInputError);
  });
});

describe("command input", () => {
  beforeEach(() => {
    harness.contexts.length = 0;
    harness.client = null;
  });

  it("fails closed before opening a transaction", async () => {
    await expect(
      executeCommand(pool, spec({ idempotencyKey: "  " }), async () => ({ ok: true })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      executeCommand(pool, spec({ scope: "" }), async () => ({ ok: true })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      executeCommand(pool, spec({ actorId: "x".repeat(257) }), async () => ({ ok: true })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.contexts).toEqual([]);
  });
});

describe("command transaction", () => {
  beforeEach(() => {
    harness.contexts.length = 0;
    harness.client = null;
  });

  it("writes audit and outbox after the claim and stores the result", async () => {
    const client = scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "INSERT INTO audit.command_audit_event" },
      { match: "INSERT INTO system.outbox_message" },
      { match: "UPDATE system.idempotency_record" },
    ]);
    const command = spec();
    const outcome = await executeCommand(pool, command, async () => ({ ok: true }));
    expect(outcome).toEqual({
      replayed: false,
      commandId: command.commandId,
      result: { ok: true },
    });
    expect(harness.contexts).toEqual([{ workspaceId: command.workspaceId, actorId: "actor-1" }]);
    expect(client.seen.map((entry) => entry.text)).toEqual([
      expect.stringContaining("INSERT INTO system.idempotency_record"),
      expect.stringContaining("INSERT INTO audit.command_audit_event"),
      expect.stringContaining("INSERT INTO system.outbox_message"),
      expect.stringContaining("UPDATE system.idempotency_record"),
    ]);
    expect(client.seen[1]?.values).toEqual([
      command.workspaceId,
      expect.any(String),
      command.commandId,
      command.correlationId,
      command.causationId,
      command.actorId,
      command.action,
      command.subjectType,
      command.subjectId,
    ]);
    expect(client.seen[3]?.values?.[3]).toBe(JSON.stringify({ ok: true }));
  });

  it("replays a completed record and skips the handler", async () => {
    const command = spec({ actorId: undefined, causationId: undefined });
    scripted([
      { match: "INSERT INTO system.idempotency_record", rowCount: 0 },
      {
        match: "SELECT fingerprint",
        rows: [
          {
            fingerprint: commandFingerprint(command.payload),
            status: "completed",
            result: { ok: true },
            command_id: command.commandId,
          },
        ],
      },
    ]);
    let calls = 0;
    const outcome = await executeCommand(pool, command, async () => {
      calls += 1;
      return { ok: false };
    });
    expect(calls).toBe(0);
    expect(outcome).toEqual({ replayed: true, commandId: command.commandId, result: { ok: true } });
    expect(harness.contexts).toEqual([{ workspaceId: command.workspaceId }]);
  });

  it("conflicts when the stored fingerprint differs", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record", rowCount: 0 },
      {
        match: "SELECT fingerprint",
        rows: [
          {
            fingerprint: "other",
            status: "completed",
            result: { ok: true },
            command_id: "00000000-0000-4000-8000-000000000099",
          },
        ],
      },
    ]);
    await expect(executeCommand(pool, spec(), async () => ({ ok: true }))).rejects.toBeInstanceOf(
      IdempotencyConflictError,
    );
  });

  it("fails closed when the claim cannot be replayed or completed", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record", rowCount: 0 },
      { match: "SELECT fingerprint", rows: [] },
    ]);
    await expect(executeCommand(pool, spec(), async () => ({ ok: true }))).rejects.toThrow(
      /lost the row/,
    );

    scripted([
      { match: "INSERT INTO system.idempotency_record", rowCount: null },
      {
        match: "SELECT fingerprint",
        rows: [
          {
            fingerprint: commandFingerprint({ label: "a" }),
            status: "started",
            result: null,
            command_id: spec().commandId,
          },
        ],
      },
    ]);
    await expect(executeCommand(pool, spec(), async () => ({ ok: true }))).rejects.toThrow(
      /not replayable/,
    );

    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "INSERT INTO audit.command_audit_event" },
      { match: "INSERT INTO system.outbox_message" },
      { match: "UPDATE system.idempotency_record", rowCount: 0 },
    ]);
    await expect(executeCommand(pool, spec(), async () => ({ ok: true }))).rejects.toThrow(
      /could not be completed/,
    );

    const client = scripted([{ match: "INSERT INTO system.idempotency_record" }]);
    await expect(
      executeCommand(pool, spec(), async () => [] as unknown as Record<string, unknown>),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(client.seen).toHaveLength(1);

    scripted([
      { match: "INSERT INTO system.idempotency_record", rowCount: 0 },
      {
        match: "SELECT fingerprint",
        rows: [
          {
            fingerprint: commandFingerprint({ label: "a" }),
            status: "completed",
            result: null,
            command_id: spec().commandId,
          },
        ],
      },
    ]);
    await expect(executeCommand(pool, spec(), async () => ({ ok: true }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
  });
});

describe("command runtime migration", () => {
  it("forces workspace RLS on idempotency, audit, outbox and the probe", () => {
    for (const table of forcedTables) {
      expect(migration).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).not.toMatch(/USING\s*\(\s*true\s*\)/i);
    expect(readFileSync(new URL("./command-runtime.ts", import.meta.url), "utf8")).toContain(
      "withTenantDbContext",
    );
  });
});
