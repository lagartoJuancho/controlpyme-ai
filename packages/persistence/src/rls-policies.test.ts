/**
 * Static gate for foundation RLS (#68, D-ARCH-248/249/276).
 * The PostgreSQL proof is rls-isolation.integration.test.ts, which the
 * persistence harness runs. This file fails the cheap test run if that
 * contract disappears from the migration or the runtime role script.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../migrations/0006_rls_policies.sql", import.meta.url),
  "utf8",
);
const roleSetup = readFileSync(new URL("../runtime-role-setup.sql", import.meta.url), "utf8");

const coveredTables = [
  '"access"."membership"',
  '"access"."session"',
  '"access"."user"',
  '"access"."workspace"',
  '"persistence"."tenancy_child"',
  '"persistence"."tenancy_parent"',
] as const;

const preTenantFunctions = [
  "access.lookup_session_by_token_hash(text)",
  "access.insert_session(uuid, text, uuid, uuid, text, timestamptz, integer, timestamptz, timestamptz, timestamptz, timestamptz)",
  "access.touch_session(uuid, timestamptz)",
  "access.revoke_session(uuid, timestamptz)",
  "access.revoke_sessions_for_user(uuid, timestamptz)",
  "access.delete_expired_sessions(timestamptz)",
  "access.lookup_user_by_workos_user_id(text)",
  "access.lookup_workspace_by_workos_organization_id(text)",
  "access.lookup_membership(uuid, uuid)",
] as const;

describe("foundation RLS migration", () => {
  it("enables and forces workspace policies on the foundation tables", () => {
    for (const table of coveredTables) {
      expect(migration).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain("NULLIF(current_setting('app.workspace_id', true), '')::uuid");
    expect(migration).not.toMatch(/USING\s*\(\s*true\s*\)/i);
    expect(migration).not.toContain("controlpyme_runtime");
  });

  it("keeps the pre-tenant definer NOLOGIN and unpublished to the runtime role", () => {
    expect(migration).toContain("controlpyme_auth_definer");
    expect(migration).toContain("NOLOGIN");
    expect(migration).toContain("BYPASSRLS");
    expect(migration).toContain("REVOKE ALL ON FUNCTION");
    expect(migration).not.toMatch(/GRANT[^;]*ON TABLE[^;]*persistence\.tenancy/i);
    expect(roleSetup).not.toMatch(/GRANT\s+controlpyme_auth_definer\s+TO/i);
    expect(roleSetup).toMatch(/ALTER ROLE controlpyme_runtime WITH NOBYPASSRLS/);
    for (const signature of preTenantFunctions) {
      expect(migration).toContain(signature);
      expect(roleSetup).toContain(signature);
    }
  });
});
