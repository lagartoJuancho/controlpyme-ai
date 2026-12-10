import { assertPostgreSqlMajor18, createPersistenceClient } from "./client.js";
import {
  assertProductionCommandEnv,
  bootstrapAdminInput,
  bootstrapProductionAdmin,
  productionAdminConnectionString,
} from "./prod-bootstrap.js";

const env = process.env;
assertProductionCommandEnv(env);
const input = bootstrapAdminInput(env);
const client = createPersistenceClient({
  connectionString: productionAdminConnectionString(env),
});

try {
  const version = await assertPostgreSqlMajor18(client);
  const created = await bootstrapProductionAdmin(client.pool, input);
  console.log(
    `persistence_bootstrap_prod_ok postgres=${version} workspace=${created.workspaceId} user=${created.userId}`,
  );
} finally {
  await client.close();
}
