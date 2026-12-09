import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { createPersistenceClient, resolveHarnessConnectionString } from "./index.js";
import {
  clearLocalRuntimePassword,
  deleteLocalDevPilot,
  seedLocalDatabase,
} from "./local-dev-pilot.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";
const runtimePassword = "local'pilot";

describe.runIf(runIntegration)("local dev seed against PostgreSQL 18", () => {
  const client = createPersistenceClient({ connectionString: resolveHarnessConnectionString() });
  const roleSql = readFileSync(new URL("../runtime-role-setup.sql", import.meta.url), "utf8");

  afterAll(async () => {
    await deleteLocalDevPilot(client);
    await clearLocalRuntimePassword(client);
    await client.close();
  });

  it("sets the runtime password without a bind parameter on ALTER ROLE", async () => {
    await seedLocalDatabase(client, runtimePassword, roleSql);
    const runtime = new pg.Client({
      host: process.env.POSTGRES_HOST,
      port: Number(process.env.POSTGRES_PORT),
      database: process.env.POSTGRES_DB,
      user: "controlpyme_runtime",
      password: runtimePassword,
    });
    await runtime.connect();
    try {
      const who = await runtime.query<{ current_user: string }>("SELECT current_user");
      expect(who.rows[0]?.current_user).toBe("controlpyme_runtime");
      const workspace = await runtime.query(
        "SELECT name FROM access.lookup_workspace_by_workos_organization_id($1)",
        ["local-dev-trazzo"],
      );
      expect(workspace.rows[0]?.name).toBe("Trazzo");
    } finally {
      await runtime.end();
    }
  });
});
