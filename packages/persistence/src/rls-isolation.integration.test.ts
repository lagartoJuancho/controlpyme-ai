/**
 * Adversarial tenant isolation for the runtime role (D-ARCH-248/249/276, #68).
 *
 * Seed and cleanup use the superuser harness login, which bypasses RLS.
 * Isolation statements run under SET LOCAL SESSION AUTHORIZATION
 * controlpyme_runtime, so the session user for that transaction is the
 * runtime role (NOSUPERUSER, NOBYPASSRLS, not the table owner). SET LOCAL ROLE
 * is not enough: SET ROLE still consults the authenticated superuser.
 * COMMIT restores the superuser, so a pooled connection does not stay runtime.
 *
 * Queries omit the application workspace filter on purpose.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveHarnessConnectionString } from "./connection.js";
import { createSqlPreTenantAccess, type PreTenantHandle } from "./pre-tenant-access.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

const coveredTables = [
  "access.membership",
  "access.session",
  "access.user",
  "access.workspace",
  "persistence.tenancy_child",
  "persistence.tenancy_parent",
] as const;

type WorkspaceMode =
  { readonly kind: "unset" } | { readonly kind: "value"; readonly workspaceId: string };

describe.runIf(runIntegration)("runtime RLS isolation (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const userA = randomUUID();
  const userB = randomUUID();
  const parentA = randomUUID();
  const parentB = randomUUID();
  const childA = randomUUID();
  const childB = randomUUID();
  const sessionA = randomUUID();
  const sessionB = randomUUID();
  const hashA = `hash_${sessionA}`;
  const hashB = `hash_${sessionB}`;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id) VALUES
         ($1, 'Company A', $2),
         ($3, 'Company B', $4)`,
      [workspaceA, `org_${workspaceA}`, workspaceB, `org_${workspaceB}`],
    );
    await pool.query(
      `INSERT INTO access."user" (id, workos_user_id, email, name) VALUES
         ($1, $2, 'a@example.com', 'Ada'),
         ($3, $4, 'b@example.com', 'Bea')`,
      [userA, `wos_${userA}`, userB, `wos_${userB}`],
    );
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status, authorization_version) VALUES
         ($1, $2, 'ADMIN', 'ACTIVE', 1),
         ($3, $4, 'ADMIN', 'ACTIVE', 1)`,
      [workspaceA, userA, workspaceB, userB],
    );
    await pool.query(
      `INSERT INTO persistence.tenancy_parent (workspace_id, id, label) VALUES
         ($1, $2, 'parent-a'),
         ($3, $4, 'parent-b')`,
      [workspaceA, parentA, workspaceB, parentB],
    );
    await pool.query(
      `INSERT INTO persistence.tenancy_child (workspace_id, id, parent_id) VALUES
         ($1, $2, $3),
         ($4, $5, $6)`,
      [workspaceA, childA, parentA, workspaceB, childB, parentB],
    );
    const authTime = new Date("2026-06-01T00:00:00Z");
    const expiresAt = new Date("2026-06-01T12:00:00Z");
    await pool.query(
      `INSERT INTO access.session (
         id, token_hash, user_id, workspace_id, external_session_id,
         auth_time, authorization_version, created_at, last_activity_at, expires_at
       ) VALUES
         ($1, $2, $3, $4, 'sid-a', $5, 1, $5, $5, $6),
         ($7, $8, $9, $10, 'sid-b', $5, 1, $5, $5, $6)`,
      [sessionA, hashA, userA, workspaceA, authTime, expiresAt, sessionB, hashB, userB, workspaceB],
    );
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM access.session WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.query(`DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.query(`DELETE FROM persistence.tenancy_child WHERE workspace_id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.query(
      `DELETE FROM persistence.tenancy_parent WHERE workspace_id = ANY($1::uuid[])`,
      [[workspaceA, workspaceB]],
    );
    await pool.query(`DELETE FROM access."user" WHERE id = ANY($1::uuid[])`, [[userA, userB]]);
    await pool.query(`DELETE FROM access.workspace WHERE id = ANY($1::uuid[])`, [
      [workspaceA, workspaceB],
    ]);
    await pool.end();
  });

  async function asRuntime<T>(
    client: pg.PoolClient,
    mode: WorkspaceMode,
    fn: (client: pg.PoolClient) => Promise<T>,
  ): Promise<T> {
    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
      if (mode.kind === "value") {
        await client.query(`SELECT set_config('app.workspace_id', $1, true)`, [mode.workspaceId]);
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

  it("forces RLS on foundation tables and keeps the runtime role from bypassing it", async () => {
    const flags = await pool.query<{
      table_name: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT n.nspname || '.' || c.relname AS table_name,
              c.relrowsecurity,
              c.relforcerowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE (n.nspname, c.relname) IN (
         ('access', 'membership'),
         ('access', 'session'),
         ('access', 'user'),
         ('access', 'workspace'),
         ('persistence', 'tenancy_child'),
         ('persistence', 'tenancy_parent')
       )
       ORDER BY 1`,
    );
    expect(flags.rows.map((row) => row.table_name)).toEqual([...coveredTables].sort());
    for (const row of flags.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }

    const probes = await pool.query<{ relrowsecurity: boolean }>(
      `SELECT c.relrowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'persistence'
         AND c.relname IN ('harness_probe', 'money_rate_probe', 'concurrency_probe')`,
    );
    expect(probes.rows).toHaveLength(3);
    for (const row of probes.rows) {
      expect(row.relrowsecurity).toBe(false);
    }

    const runtime = await pool.query<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcanlogin: boolean;
    }>(
      `SELECT rolsuper, rolbypassrls, rolcanlogin
       FROM pg_roles WHERE rolname = 'controlpyme_runtime'`,
    );
    expect(runtime.rows[0]).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcanlogin: true,
    });
    const owned = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM pg_tables
       WHERE schemaname IN ('access', 'persistence')
         AND tableowner = 'controlpyme_runtime'`,
    );
    expect(owned.rows[0]?.count).toBe("0");

    const definer = await pool.query<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcanlogin: boolean;
      member: boolean;
      tenancy: boolean;
    }>(
      `SELECT rolsuper, rolbypassrls, rolcanlogin,
              pg_has_role('controlpyme_runtime', 'controlpyme_auth_definer', 'member') AS member,
              has_table_privilege('controlpyme_auth_definer', 'persistence.tenancy_parent', 'SELECT') AS tenancy
       FROM pg_roles WHERE rolname = 'controlpyme_auth_definer'`,
    );
    expect(definer.rows[0]).toEqual({
      rolsuper: false,
      rolbypassrls: true,
      rolcanlogin: false,
      member: false,
      tenancy: false,
    });

    const executable = await pool.query<{ signature: string }>(
      `SELECT n.nspname || '.' || p.proname AS signature
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname IN ('access', 'persistence')
         AND has_function_privilege('controlpyme_runtime', p.oid, 'EXECUTE')
       ORDER BY 1`,
    );
    expect(executable.rows.map((row) => row.signature)).toEqual([
      "access.accept_workspace_invitation",
      "access.create_workspace_invitation",
      "access.delete_expired_sessions",
      "access.insert_session",
      "access.list_workspace_invitations",
      "access.list_workspace_members",
      "access.lookup_membership",
      "access.lookup_session_by_token_hash",
      "access.lookup_user_by_workos_user_id",
      "access.lookup_workspace_by_id",
      "access.lookup_workspace_by_workos_organization_id",
      "access.revoke_session",
      "access.revoke_sessions_for_user",
      "access.revoke_workspace_invitation",
      "access.set_workspace_member_role",
      "access.set_workspace_member_status",
      "access.touch_session",
    ]);
  });

  it("hides every foundation row when the pooled session has no workspace", async () => {
    const client = await pool.connect();
    try {
      await asRuntime(client, { kind: "unset" }, async (query) => {
        for (const table of coveredTables) {
          const from = table === "access.user" ? 'access."user"' : table;
          const rows = await query.query(`SELECT 1 FROM ${from}`);
          expect(rows.rows).toHaveLength(0);
        }
        const setting = await query.query<{ value: string | null; session_user: string }>(
          `SELECT current_setting('app.workspace_id', true) AS value, session_user`,
        );
        expect(setting.rows[0]?.session_user).toBe("controlpyme_runtime");
        expect(setting.rows[0]?.value ?? "").toBe("");
      });

      await expect(
        asRuntime(client, { kind: "value", workspaceId: "" }, async (query) => {
          await query.query(
            `INSERT INTO persistence.tenancy_parent (workspace_id, id, label) VALUES ($1, $2, 'empty')`,
            [workspaceA, randomUUID()],
          );
        }),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        asRuntime(client, { kind: "value", workspaceId: "not-a-uuid" }, async (query) => {
          await query.query(`SELECT 1 FROM persistence.tenancy_parent`);
        }),
      ).rejects.toThrow(/invalid input syntax for type uuid/i);
    } finally {
      client.release();
    }
  });

  it("returns only the current workspace when SQL omits the tenant filter", async () => {
    const client = await pool.connect();
    try {
      const seen = await asRuntime(
        client,
        { kind: "value", workspaceId: workspaceA },
        async (query) => {
          const parents = await query.query<{ id: string }>(
            `SELECT id::text AS id FROM persistence.tenancy_parent`,
          );
          const children = await query.query<{ id: string }>(
            `SELECT id::text AS id FROM persistence.tenancy_child`,
          );
          const memberships = await query.query<{ workspace_id: string }>(
            `SELECT workspace_id::text AS workspace_id FROM access.membership`,
          );
          const sessions = await query.query<{ id: string }>(
            `SELECT id::text AS id FROM access.session`,
          );
          const workspaces = await query.query<{ id: string }>(
            `SELECT id::text AS id FROM access.workspace`,
          );
          const users = await query.query<{ email: string }>(`SELECT email FROM access."user"`);
          return { parents, children, memberships, sessions, workspaces, users };
        },
      );
      expect(seen.parents.rows.map((row) => row.id)).toEqual([parentA]);
      expect(seen.children.rows.map((row) => row.id)).toEqual([childA]);
      expect(seen.memberships.rows.map((row) => row.workspace_id)).toEqual([workspaceA]);
      expect(seen.sessions.rows.map((row) => row.id)).toEqual([sessionA]);
      expect(seen.workspaces.rows.map((row) => row.id)).toEqual([workspaceA]);
      expect(seen.users.rows.map((row) => row.email)).toEqual(["a@example.com"]);
    } finally {
      client.release();
    }
  });

  it("rejects cross-tenant inserts and updates, and deletes only the current workspace", async () => {
    const client = await pool.connect();
    const extraA = randomUUID();
    const extraB = randomUUID();
    try {
      await pool.query(
        `INSERT INTO persistence.tenancy_parent (workspace_id, id, label) VALUES
           ($1, $2, 'extra-a'),
           ($3, $4, 'extra-b')`,
        [workspaceA, extraA, workspaceB, extraB],
      );

      await expect(
        asRuntime(client, { kind: "value", workspaceId: workspaceA }, async (query) => {
          await query.query(
            `INSERT INTO persistence.tenancy_parent (workspace_id, id, label) VALUES ($1, $2, 'smuggled')`,
            [workspaceB, randomUUID()],
          );
        }),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        asRuntime(client, { kind: "value", workspaceId: workspaceA }, async (query) => {
          await query.query(
            `UPDATE persistence.tenancy_parent SET workspace_id = $1 WHERE id = $2`,
            [workspaceB, parentA],
          );
        }),
      ).rejects.toThrow(/row-level security/i);

      const updated = await asRuntime(
        client,
        { kind: "value", workspaceId: workspaceA },
        async (query) => query.query(`UPDATE persistence.tenancy_parent SET label = 'changed-a'`),
      );
      expect(updated.rowCount).toBe(2);

      const labels = await pool.query<{ id: string; label: string }>(
        `SELECT id::text AS id, label FROM persistence.tenancy_parent WHERE id = ANY($1::uuid[])`,
        [[parentA, parentB, extraA, extraB]],
      );
      const byId = new Map(labels.rows.map((row) => [row.id, row.label]));
      expect(byId.get(parentA)).toBe("changed-a");
      expect(byId.get(extraA)).toBe("changed-a");
      expect(byId.get(parentB)).toBe("parent-b");
      expect(byId.get(extraB)).toBe("extra-b");

      const deleted = await asRuntime(
        client,
        { kind: "value", workspaceId: workspaceA },
        async (query) =>
          query.query(`DELETE FROM persistence.tenancy_parent WHERE id = ANY($1::uuid[])`, [
            [extraA, extraB],
          ]),
      );
      expect(deleted.rowCount).toBe(1);
      const remaining = await pool.query<{ id: string }>(
        `SELECT id::text AS id FROM persistence.tenancy_parent WHERE id = ANY($1::uuid[])`,
        [[extraA, extraB]],
      );
      expect(remaining.rows.map((row) => row.id)).toEqual([extraB]);

      await pool.query(`UPDATE persistence.tenancy_parent SET label = 'parent-a' WHERE id = $1`, [
        parentA,
      ]);
      await pool.query(`DELETE FROM persistence.tenancy_parent WHERE id = $1`, [extraB]);

      const untouched = await asRuntime(client, { kind: "unset" }, async (query) =>
        query.query(`DELETE FROM access.session`),
      );
      expect(untouched.rowCount).toBe(0);
      const sessions = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM access.session WHERE id = ANY($1::uuid[])`,
        [[sessionA, sessionB]],
      );
      expect(sessions.rows[0]?.count).toBe("2");
    } finally {
      client.release();
    }
  });

  it("does not keep a workspace on a reused pooled connection", async () => {
    const client = await pool.connect();
    try {
      const first = await asRuntime(
        client,
        { kind: "value", workspaceId: workspaceA },
        async (query) =>
          query.query<{ id: string }>(`SELECT id::text AS id FROM persistence.tenancy_parent`),
      );
      expect(first.rows.map((row) => row.id).sort()).toEqual([parentA]);

      const cleared = await asRuntime(client, { kind: "unset" }, async (query) => {
        const setting = await query.query<{ value: string | null }>(
          `SELECT current_setting('app.workspace_id', true) AS value`,
        );
        const rows = await query.query(`SELECT 1 FROM persistence.tenancy_parent`);
        return { setting: setting.rows[0]?.value ?? null, count: rows.rows.length };
      });
      // SET LOCAL leaves a custom GUC as '' once the transaction ends. NULLIF
      // treats that the same as a missing setting, so the next checkout sees nothing.
      expect(cleared.count).toBe(0);
      expect(cleared.setting ?? "").toBe("");

      const second = await asRuntime(
        client,
        { kind: "value", workspaceId: workspaceB },
        async (query) =>
          query.query<{ id: string }>(`SELECT id::text AS id FROM persistence.tenancy_parent`),
      );
      expect(second.rows.map((row) => row.id)).toEqual([parentB]);
    } finally {
      client.release();
    }

    const borrowed = await pool.connect();
    try {
      const afterRelease = await asRuntime(borrowed, { kind: "unset" }, async (query) => {
        const rows = await query.query<{ id: string }>(
          `SELECT id::text AS id FROM persistence.tenancy_parent`,
        );
        return rows.rows.map((row) => row.id);
      });
      expect(afterRelease).toEqual([]);
    } finally {
      borrowed.release();
    }
  });

  it("keeps pre-tenant session lookup to one token and blocks a general read", async () => {
    const client = await pool.connect();
    const runtimeAccess: PreTenantHandle = createSqlPreTenantAccess({
      async query(text, values) {
        return asRuntime(client, { kind: "unset" }, (query) => query.query(text, values));
      },
      async end() {},
    });
    try {
      await expect(
        asRuntime(client, { kind: "unset" }, (query) =>
          query.query(`SET ROLE controlpyme_auth_definer`),
        ),
      ).rejects.toThrow(/permission denied/i);

      const found = await runtimeAccess.findSessionByTokenHash(hashA);
      expect(found?.id).toBe(sessionA);
      expect(found?.workspaceId).toBe(workspaceA);
      expect(await runtimeAccess.findSessionByTokenHash("missing-token")).toBeNull();
      expect(await runtimeAccess.findSessionByTokenHash(hashB)).toMatchObject({
        id: sessionB,
        workspaceId: workspaceB,
      });

      const listed = await asRuntime(client, { kind: "unset" }, (query) =>
        query.query(`SELECT id FROM access.session`),
      );
      expect(listed.rows).toHaveLength(0);
      const tenancy = await asRuntime(client, { kind: "unset" }, (query) =>
        query.query(`SELECT id FROM persistence.tenancy_parent`),
      );
      expect(tenancy.rows).toHaveLength(0);

      const users = await runtimeAccess.findUsersByWorkosUserId(`wos_${userA}`);
      expect(users.map((user) => user.email)).toEqual(["a@example.com"]);
      expect(await runtimeAccess.findUsersByWorkosUserId("missing-user")).toEqual([]);
      const companies = await runtimeAccess.findWorkspacesByWorkosOrganizationId(
        `org_${workspaceB}`,
      );
      expect(companies.map((company) => company.id)).toEqual([workspaceB]);
      const membership = await runtimeAccess.findMembership(userA, workspaceA);
      expect(membership?.role).toBe("ADMIN");
      expect(await runtimeAccess.findMembership(userA, workspaceB)).toBeNull();

      const beforeReset = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM access.session WHERE id = ANY($1::uuid[])`,
        [[sessionA, sessionB]],
      );
      await runtimeAccess.reset();
      const afterReset = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM access.session WHERE id = ANY($1::uuid[])`,
        [[sessionA, sessionB]],
      );
      expect(afterReset.rows[0]?.count).toBe(beforeReset.rows[0]?.count);

      const insertedId = randomUUID();
      await runtimeAccess.insertSession({
        id: insertedId,
        tokenHash: `hash_${insertedId}`,
        userId: userA,
        workspaceId: workspaceB,
        externalSessionId: null,
        authTime: new Date("2026-06-01T00:00:00Z"),
        authorizationVersion: 1,
        createdAt: new Date("2026-06-01T00:00:00Z"),
        lastActivityAt: new Date("2026-06-01T00:00:00Z"),
        expiresAt: new Date("2026-06-01T01:00:00Z"),
        revokedAt: null,
      });
      const hidden = await asRuntime(client, { kind: "unset" }, (query) =>
        query.query(`SELECT id FROM access.session WHERE id = $1`, [insertedId]),
      );
      expect(hidden.rows).toHaveLength(0);
      expect((await runtimeAccess.findSessionByTokenHash(`hash_${insertedId}`))?.workspaceId).toBe(
        workspaceB,
      );
      expect(
        await runtimeAccess.deleteExpiredSessions(new Date("2026-06-01T02:00:00Z")),
      ).toBeGreaterThanOrEqual(1);
      expect(await runtimeAccess.findSessionByTokenHash(`hash_${insertedId}`)).toBeNull();
      const originals = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM access.session WHERE id = ANY($1::uuid[])`,
        [[sessionA, sessionB]],
      );
      expect(originals.rows[0]?.count).toBe("2");
    } finally {
      client.release();
    }
  });
});
