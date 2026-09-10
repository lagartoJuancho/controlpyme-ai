import {
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  resolveHarnessConnectionString,
} from "./index.js";

const connectionString = resolveHarnessConnectionString();
const client = createPersistenceClient({ connectionString });

try {
  const version = await assertPostgreSqlMajor18(client);
  await applyMigrations(client);
  console.log(`persistence_migrate_ok postgres=${version}`);
} finally {
  await client.close();
}
