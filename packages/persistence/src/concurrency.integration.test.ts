/**
 * PostgreSQL concurrency proofs for optimistic/pessimistic locking (EP-14-003 / #39).
 * Authority is lock timeouts / row counts — not sleeps.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrations,
  assertPostgreSqlMajor18,
  assertSessionIsolationReadCommitted,
  beginReadCommitted,
  CONCURRENCY_PROBE_RELATION,
  commitTransaction,
  createPersistenceClient,
  executeExplicitSql,
  isLockTimeoutError,
  MissingLockTargetError,
  NonCanonicalLockOrderError,
  NoOpenTransactionError,
  rollbackTransaction,
  selectForUpdateByIds,
  updateWithExpectedRowVersion,
  type PersistenceClient,
} from "./index.js";
import { resolveHarnessConnectionString } from "./connection.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("concurrency primitives (PostgreSQL)", () => {
  let client: PersistenceClient;

  beforeAll(async () => {
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await applyMigrations(client);
  });

  afterAll(async () => {
    await client.close();
  });

  async function seedRow(id: string, label: string): Promise<void> {
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.concurrency_probe(id, label, row_version)
       VALUES ($1, $2, 1)
       ON CONFLICT (id) DO UPDATE
         SET label = EXCLUDED.label, row_version = 1`,
      [id, label],
    );
  }

  it("uses READ COMMITTED inside locking transactions (not SERIALIZABLE)", async () => {
    const conn = await client.pool.connect();
    try {
      await beginReadCommitted(conn);
      await assertSessionIsolationReadCommitted(conn);
      const result = await conn.query<{ transaction_isolation: string }>(
        "SHOW transaction_isolation",
      );
      expect(result.rows[0]?.transaction_isolation.toLowerCase()).toBe("read committed");
      await rollbackTransaction(conn);
    } finally {
      conn.release();
    }
  });

  it("allows only one of two writers with the same row_version to confirm update", async () => {
    const id = "opt-conflict-1";
    await seedRow(id, "initial");

    const connA = await client.pool.connect();
    const connB = await client.pool.connect();

    async function attempt(
      conn: typeof connA,
      label: string,
    ): Promise<Awaited<ReturnType<typeof updateWithExpectedRowVersion>>> {
      await beginReadCommitted(conn);
      const result = await updateWithExpectedRowVersion(conn, {
        relation: CONCURRENCY_PROBE_RELATION,
        id,
        expectedVersion: 1,
        assignmentsSql: `"label" = $3`,
        assignmentParams: [label],
      });
      // Commit immediately so the waiting peer can re-evaluate WHERE (no test deadlock).
      if (result.kind === "updated") {
        await commitTransaction(conn);
      } else {
        await rollbackTransaction(conn);
      }
      return result;
    }

    try {
      const [first, second] = await Promise.all([
        attempt(connA, "writer-a"),
        attempt(connB, "writer-b"),
      ]);

      const kinds = [first.kind, second.kind].sort();
      expect(kinds).toEqual(["optimistic_lock_conflict", "updated"]);

      const updated = first.kind === "updated" ? first : second;
      const conflict = first.kind === "optimistic_lock_conflict" ? first : second;
      expect(updated.kind).toBe("updated");
      if (updated.kind === "updated") {
        expect(updated.newVersion).toBe(2);
      }
      expect(conflict).toEqual({
        kind: "optimistic_lock_conflict",
        expectedVersion: 1,
      });

      const rows = await executeExplicitSql<{ label: string; row_version: number }>(
        client,
        `SELECT label, row_version FROM persistence.concurrency_probe WHERE id = $1`,
        [id],
      );
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0]?.row_version).toBe(2);
      expect(["writer-a", "writer-b"]).toContain(rows.rows[0]?.label);
    } finally {
      connA.release();
      connB.release();
    }
  });

  it("rejects stale row_version without silent overwrite", async () => {
    const id = "opt-stale-1";
    await seedRow(id, "v1");

    const connFresh = await client.pool.connect();
    try {
      await beginReadCommitted(connFresh);
      const fresh = await updateWithExpectedRowVersion(connFresh, {
        relation: CONCURRENCY_PROBE_RELATION,
        id,
        expectedVersion: 1,
        assignmentsSql: `"label" = $3`,
        assignmentParams: ["fresh"],
      });
      expect(fresh.kind).toBe("updated");
      await commitTransaction(connFresh);
    } finally {
      connFresh.release();
    }

    const connStale = await client.pool.connect();
    try {
      await beginReadCommitted(connStale);
      const stale = await updateWithExpectedRowVersion(connStale, {
        relation: CONCURRENCY_PROBE_RELATION,
        id,
        expectedVersion: 1,
        assignmentsSql: `"label" = $3`,
        assignmentParams: ["stale-overwrite"],
      });
      expect(stale).toEqual({
        kind: "optimistic_lock_conflict",
        expectedVersion: 1,
      });
      await commitTransaction(connStale);
    } finally {
      connStale.release();
    }

    const rows = await executeExplicitSql<{ label: string; row_version: number }>(
      client,
      `SELECT label, row_version FROM persistence.concurrency_probe WHERE id = $1`,
      [id],
    );
    expect(rows.rows[0]).toEqual({ label: "fresh", row_version: 2 });
  });

  it("blocks FOR UPDATE until holder commits, observable via lock_timeout", async () => {
    const id = "pes-block-1";
    await seedRow(id, "locked");

    const holder = await client.pool.connect();
    const waiter = await client.pool.connect();
    try {
      await beginReadCommitted(holder);
      const held = await selectForUpdateByIds(holder, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: [id],
      });
      expect(held.rows).toHaveLength(1);

      await beginReadCommitted(waiter);
      try {
        await selectForUpdateByIds(waiter, {
          relation: CONCURRENCY_PROBE_RELATION,
          ids: [id],
          lockTimeout: "200ms",
        });
        expect.fail("expected lock timeout while holder keeps FOR UPDATE");
      } catch (error) {
        expect(isLockTimeoutError(error)).toBe(true);
      }
      // Error aborts the waiter transaction; open a fresh one after holder releases.
      await rollbackTransaction(waiter);

      await commitTransaction(holder);

      await beginReadCommitted(waiter);
      const afterRelease = await selectForUpdateByIds(waiter, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: [id],
        lockTimeout: "1s",
      });
      expect(afterRelease.rows).toHaveLength(1);
      await commitTransaction(waiter);
    } finally {
      try {
        await rollbackTransaction(holder);
      } catch {
        /* already committed/rolled back */
      }
      try {
        await rollbackTransaction(waiter);
      } catch {
        /* already committed/rolled back */
      }
      holder.release();
      waiter.release();
    }
  });

  it("multi-lock helper acquires row locks in canonical ID order", async () => {
    await seedRow("lock-c", "c");
    await seedRow("lock-a", "a");
    await seedRow("lock-b", "b");

    // Proof of acquisition order (not merely returned-row ORDER BY):
    // holder keeps lock-b. Waiter requests [lock-b, lock-a] (normalize → a then b).
    // If locks are taken sequentially in canonical order, waiter holds lock-a while
    // blocked on lock-b — observed when a third session times out on lock-a.
    const holder = await client.pool.connect();
    const waiter = await client.pool.connect();
    const observer = await client.pool.connect();
    try {
      await beginReadCommitted(holder);
      const held = await selectForUpdateByIds(holder, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: ["lock-b"],
      });
      expect(held.rows).toHaveLength(1);

      await beginReadCommitted(waiter);
      const waiterPromise = selectForUpdateByIds<{ id: string }>(waiter, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: ["lock-b", "lock-a", "lock-c"],
        orderPolicy: "normalize",
        lockTimeout: "5s",
      });

      let sawLockAHeldByWaiter = false;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        await beginReadCommitted(observer);
        try {
          await selectForUpdateByIds(observer, {
            relation: CONCURRENCY_PROBE_RELATION,
            ids: ["lock-a"],
            lockTimeout: "50ms",
          });
          await rollbackTransaction(observer);
        } catch (error) {
          expect(isLockTimeoutError(error)).toBe(true);
          sawLockAHeldByWaiter = true;
          try {
            await rollbackTransaction(observer);
          } catch {
            /* aborted by lock timeout */
          }
          break;
        }
      }
      expect(sawLockAHeldByWaiter).toBe(true);

      await commitTransaction(holder);
      const locked = await waiterPromise;
      expect(locked.rows.map((row) => row.id)).toEqual(["lock-a", "lock-b", "lock-c"]);
      await commitTransaction(waiter);
    } finally {
      for (const conn of [holder, waiter, observer]) {
        try {
          await rollbackTransaction(conn);
        } catch {
          /* already committed/rolled back */
        }
        conn.release();
      }
    }
  });

  it("reject policy fails closed on reverse lock order from caller", async () => {
    await seedRow("ord-1", "one");
    await seedRow("ord-2", "two");

    const conn = await client.pool.connect();
    try {
      await beginReadCommitted(conn);
      await expect(
        selectForUpdateByIds(conn, {
          relation: CONCURRENCY_PROBE_RELATION,
          ids: ["ord-2", "ord-1"],
          orderPolicy: "reject",
        }),
      ).rejects.toBeInstanceOf(NonCanonicalLockOrderError);
      await rollbackTransaction(conn);
    } finally {
      conn.release();
    }
  });

  it("fail closed when FOR UPDATE is attempted outside a transaction block", async () => {
    await seedRow("pes-no-txn", "outside");
    const conn = await client.pool.connect();
    try {
      await expect(
        selectForUpdateByIds(conn, {
          relation: CONCURRENCY_PROBE_RELATION,
          ids: ["pes-no-txn"],
        }),
      ).rejects.toBeInstanceOf(NoOpenTransactionError);
    } finally {
      conn.release();
    }
  });

  it("fail closed when a requested lock target is missing", async () => {
    await seedRow("pes-present", "present");
    const conn = await client.pool.connect();
    try {
      await beginReadCommitted(conn);
      await expect(
        selectForUpdateByIds(conn, {
          relation: CONCURRENCY_PROBE_RELATION,
          ids: ["pes-present", "pes-absent"],
        }),
      ).rejects.toBeInstanceOf(MissingLockTargetError);
      await rollbackTransaction(conn);
    } finally {
      conn.release();
    }
  });

  it("rollback releases locks and leaves no partial write", async () => {
    const id = "rollback-1";
    await seedRow(id, "original");

    const writer = await client.pool.connect();
    const observer = await client.pool.connect();
    try {
      await beginReadCommitted(writer);
      await selectForUpdateByIds(writer, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: [id],
      });
      await writer.query(
        `UPDATE persistence.concurrency_probe SET label = $2, row_version = row_version + 1 WHERE id = $1`,
        [id, "partial"],
      );

      await beginReadCommitted(observer);
      try {
        await selectForUpdateByIds(observer, {
          relation: CONCURRENCY_PROBE_RELATION,
          ids: [id],
          lockTimeout: "200ms",
        });
        expect.fail("expected lock timeout while writer holds uncommitted update");
      } catch (error) {
        expect(isLockTimeoutError(error)).toBe(true);
      }
      await rollbackTransaction(observer);

      await rollbackTransaction(writer);

      await beginReadCommitted(observer);
      const afterRollback = await selectForUpdateByIds<{
        id: string;
        label: string;
        row_version: number;
      }>(observer, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: [id],
        lockTimeout: "1s",
      });
      expect(afterRollback.rows[0]).toEqual({
        id,
        label: "original",
        row_version: 1,
      });
      await commitTransaction(observer);
    } finally {
      try {
        await rollbackTransaction(writer);
      } catch {
        /* already rolled back */
      }
      try {
        await rollbackTransaction(observer);
      } catch {
        /* already committed/rolled back */
      }
      writer.release();
      observer.release();
    }
  });
});
