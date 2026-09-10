import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema/index.js";

export type PersistenceConnectionOptions = {
  readonly connectionString: string;
};

export type PersistenceClient = {
  readonly pool: pg.Pool;
  readonly db: ReturnType<typeof drizzle<typeof schema>>;
  close(): Promise<void>;
};

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

export function migrationsFolder(): string {
  return join(packageRoot, "migrations");
}

export function createPersistenceClient(options: PersistenceConnectionOptions): PersistenceClient {
  const pool = new pg.Pool({ connectionString: options.connectionString });
  const db = drizzle(pool, { schema });
  return {
    pool,
    db,
    async close() {
      await pool.end();
    },
  };
}

export async function applyMigrations(client: PersistenceClient): Promise<void> {
  await migrate(client.db, { migrationsFolder: migrationsFolder() });
}

export async function assertPostgreSqlMajor18(client: PersistenceClient): Promise<string> {
  const result = await client.pool.query<{ server_version: string }>("SHOW server_version");
  const version = result.rows[0]?.server_version;
  if (version === undefined || !version.startsWith("18.")) {
    throw new Error(`Expected PostgreSQL 18.x, received ${String(version)}`);
  }
  return version;
}

export async function executeExplicitSql<T extends pg.QueryResultRow>(
  client: PersistenceClient,
  sql: string,
  params: readonly unknown[] = [],
): Promise<pg.QueryResult<T>> {
  return client.pool.query<T>(sql, [...params]);
}
