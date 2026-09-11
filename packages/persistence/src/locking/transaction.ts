/**
 * Dedicated-connection transaction helpers for locking primitives.
 * No domain / financial rules.
 */
import type pg from "pg";
import { assertSessionIsolationReadCommitted, beginReadCommitted } from "./isolation.js";

export type Queryable = Pick<pg.PoolClient, "query">;

export async function withTransactionClient<T>(
  pool: pg.Pool,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await beginReadCommitted(client);
    await assertSessionIsolationReadCommitted(client);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback failures; original error is authoritative
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function rollbackTransaction(client: pg.PoolClient): Promise<void> {
  await client.query("ROLLBACK");
}

export async function commitTransaction(client: pg.PoolClient): Promise<void> {
  await client.query("COMMIT");
}
