import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertPostgreSqlMajor18, applyMigrations, createPersistenceClient } from "./client.js";
import {
  applyRuntimeRolePassword,
  assertProductionCommandEnv,
  preparedRuntimeRoleSql,
  productionAdminConnectionString,
  runtimeRolePassword,
} from "./prod-bootstrap.js";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = process.env;
assertProductionCommandEnv(env);
const client = createPersistenceClient({
  connectionString: productionAdminConnectionString(env),
});
const roleSql = readFileSync(join(packageRoot, "runtime-role-setup.sql"), "utf8");
const password = runtimeRolePassword(env);

try {
  const version = await assertPostgreSqlMajor18(client);
  await applyMigrations(client);
  const database = await client.pool.query<{ name: string }>("SELECT current_database() AS name");
  const name = database.rows[0]?.name;
  if (!name) {
    throw new Error("could not read the current database name");
  }
  await client.pool.query(preparedRuntimeRoleSql(roleSql, name));
  await applyRuntimeRolePassword(client.pool, password);
  console.log(`persistence_migrate_prod_ok postgres=${version}`);
} finally {
  await client.close();
}
