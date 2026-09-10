/**
 * Public entrypoint for @controlpyme/persistence.
 * Ownership: platform. Domain and Shared Kernel must not import this package.
 */
export const persistencePackage = {
  name: "@controlpyme/persistence",
  ownership: "platform",
  orm: "drizzle-orm",
  driver: "pg",
  postgresMajor: 18,
} as const;

export {
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  executeExplicitSql,
  migrationsFolder,
  type PersistenceClient,
  type PersistenceConnectionOptions,
} from "./client.js";
export { harnessProbe, persistenceSchema } from "./schema/index.js";
export { resolveHarnessConnectionString } from "./connection.js";
