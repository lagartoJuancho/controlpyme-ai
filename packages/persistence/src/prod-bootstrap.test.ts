import { describe, expect, it } from "vitest";
import {
  RUNTIME_ROLE_PASSWORD_APPLY_SQL,
  applyRuntimeRolePassword,
  assertProductionCommandEnv,
  bootstrapAdminInput,
  bootstrapProductionAdmin,
  productionAdminConnectionString,
  runtimeRolePassword,
} from "./prod-bootstrap.js";

const base = {
  APP_ENV: "production",
  POSTGRES_HOST: "postgres",
  POSTGRES_PORT: "5432",
  POSTGRES_DB: "controlpyme",
  POSTGRES_PASSWORD: "replace-me",
} as const;

describe("production persistence commands", () => {
  it("refuses local dev auth and non-production environments", () => {
    expect(() =>
      assertProductionCommandEnv({ APP_ENV: "production", CPY_LOCAL_DEV_AUTH: "true" }),
    ).toThrow(/CPY_LOCAL_DEV_AUTH=true is refused outside APP_ENV=local/);
    expect(() => assertProductionCommandEnv({ APP_ENV: "local" })).toThrow(
      /APP_ENV=production or APP_ENV=staging/,
    );
    expect(assertProductionCommandEnv({ APP_ENV: "staging" })).toBe("staging");
  });

  it("builds an owner connection string without embedding the password in an error", () => {
    const url = new URL(productionAdminConnectionString(base));
    expect(url.protocol).toBe("postgresql:");
    expect(url.username).toBe("controlpyme");
    expect(decodeURIComponent(url.password)).toBe("replace-me");
    expect(url.hostname).toBe("postgres");
    expect(url.port).toBe("5432");
    expect(url.pathname).toBe("/controlpyme");
    expect(
      new URL(productionAdminConnectionString({ ...base, CPY_MIGRATION_USER: "owner" })).username,
    ).toBe("owner");
    expect(runtimeRolePassword({ ...base, CPY_RUNTIME_PASSWORD: "runtime-secret" })).toBe(
      "runtime-secret",
    );
    expect(() => productionAdminConnectionString({ APP_ENV: "production" })).toThrow(
      /POSTGRES_HOST is required/,
    );
  });

  it("sets the runtime password with format(%L) and clears the setting", async () => {
    const texts: string[] = [];
    const values: unknown[][] = [];
    await applyRuntimeRolePassword(
      {
        async query(text, params) {
          texts.push(text);
          values.push([...(params ?? [])]);
          return { rows: [] };
        },
      },
      "runtime-secret",
    );
    expect(texts[0]).toContain("set_config");
    expect(texts[1]).toBe(RUNTIME_ROLE_PASSWORD_APPLY_SQL);
    expect(texts[1]).toContain("%L");
    expect(texts.join("\n")).not.toContain("runtime-secret");
    expect(values[0]).toEqual(["runtime-secret"]);
    expect(texts[2]).toContain("set_config");
  });

  it("creates the workspace and admin once", async () => {
    const workspaces: Array<{ id: string; org: string }> = [];
    const users: Array<{ id: string; workos: string }> = [];
    const memberships: string[] = [];
    let ids = 0;
    const client = {
      async query(text: string, params?: readonly unknown[]) {
        if (text.startsWith("SELECT id FROM access.workspace")) {
          const found = workspaces.find((item) => item.org === params?.[0]);
          return { rows: found === undefined ? [] : [{ id: found.id }] };
        }
        if (text.includes("INSERT INTO access.workspace")) {
          workspaces.push({ id: String(params?.[0]), org: String(params?.[2]) });
          return { rows: [] };
        }
        if (text.includes('FROM access."user"')) {
          const found = users.find((item) => item.workos === params?.[0]);
          return { rows: found === undefined ? [] : [{ id: found.id }] };
        }
        if (text.includes('INSERT INTO access."user"')) {
          users.push({ id: String(params?.[0]), workos: String(params?.[1]) });
          return { rows: [] };
        }
        if (text.includes("INSERT INTO access.membership")) {
          expect(text).toContain("ON CONFLICT");
          memberships.push(`${String(params?.[0])}:${String(params?.[1])}`);
          return { rows: [] };
        }
        throw new Error(`unexpected ${text}`);
      },
    };
    const input = bootstrapAdminInput({
      ...base,
      CPY_BOOTSTRAP_WORKSPACE_NAME: "Trazzo",
      CPY_BOOTSTRAP_WORKOS_ORG_ID: "org_trazzo",
      CPY_BOOTSTRAP_ADMIN_WORKOS_USER_ID: "user_admin",
      CPY_BOOTSTRAP_ADMIN_EMAIL: "admin@example.com",
      CPY_BOOTSTRAP_ADMIN_NAME: "Admin",
    });
    const first = await bootstrapProductionAdmin(client, input, () => `id-${++ids}`);
    const second = await bootstrapProductionAdmin(client, input, () => `id-${++ids}`);
    expect(first).toEqual(second);
    expect(workspaces).toHaveLength(1);
    expect(users).toHaveLength(1);
    expect(memberships).toEqual(["id-1:id-2", "id-1:id-2"]);
  });
});
