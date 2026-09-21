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

/**
 * Monotonically advance authorization_version for a Membership (EP-14-004 / #64, G3-7).
 *
 * Increments the version by 1 in a transaction-safe manner. The version can never be
 * reduced. Concurrent calls will serialize and both increments will be applied.
 *
 * Returns the new authorization_version after the increment.
 *
 * Baseline: D-ARCH-252, D-ARCH-350, G3-7.
 *
 * @throws Error if membership not found
 */
export async function advanceMembershipAuthorizationVersion(
  client: PersistenceClient,
  workspaceId: string,
  userId: string,
): Promise<number> {
  const result = await client.pool.query<{ authorization_version: number }>(
    `
    UPDATE access.membership
    SET authorization_version = authorization_version + 1,
        updated_at = now()
    WHERE workspace_id = $1 AND user_id = $2
    RETURNING authorization_version
    `,
    [workspaceId, userId],
  );

  if (result.rows.length === 0) {
    throw new Error(`Membership not found for workspace ${workspaceId} and user ${userId}`);
  }

  const row = result.rows[0];
  if (!row) {
    throw new Error(`Unexpected empty result for workspace ${workspaceId} and user ${userId}`);
  }

  return row.authorization_version;
}
