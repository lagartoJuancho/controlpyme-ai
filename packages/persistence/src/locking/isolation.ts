/**
 * Transaction isolation policy for persistence (D-ARCH-052).
 * READ COMMITTED is the base; concurrency uses explicit row locks, not SERIALIZABLE.
 */
import type pg from "pg";

export const DEFAULT_TRANSACTION_ISOLATION = "READ COMMITTED" as const;

export type TransactionIsolation = typeof DEFAULT_TRANSACTION_ISOLATION;

export async function beginReadCommitted(client: pg.PoolClient): Promise<void> {
  await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
}

export async function assertSessionIsolationReadCommitted(client: pg.PoolClient): Promise<void> {
  const result = await client.query<{ transaction_isolation: string }>(
    "SHOW transaction_isolation",
  );
  const value = result.rows[0]?.transaction_isolation?.toLowerCase();
  if (value !== "read committed") {
    throw new Error(
      `Expected transaction_isolation=read committed (D-ARCH-052); received ${String(value)}`,
    );
  }
}
