/**
 * Pessimistic locking via explicit `SELECT ... FOR UPDATE` (D-ARCH-050 / D-ARCH-332).
 * Multi-lock acquisition always goes through canonical ID order (D-ARCH-051).
 * Boundaries: no financial / allocation rules.
 */
import type pg from "pg";
import {
  applyCanonicalLockOrder,
  lockIdKey,
  type CanonicalLockOrderPolicy,
  type LockId,
} from "./canonical-lock-order.js";
import { quoteQualifiedRelation, type QualifiedRelation } from "./qualified-relation.js";
import type { Queryable } from "./transaction.js";

export type SelectForUpdateOptions = {
  readonly relation: QualifiedRelation;
  readonly ids: readonly LockId[];
  /** Default `normalize`. Use `reject` to fail closed on reverse/unsorted caller order. */
  readonly orderPolicy?: CanonicalLockOrderPolicy;
  readonly idColumn?: string;
  /** Optional `SET LOCAL lock_timeout` (e.g. '250ms') before lock queries. */
  readonly lockTimeout?: string;
};

export class NoOpenTransactionError extends Error {
  readonly kind = "no_open_transaction" as const;

  constructor() {
    super(
      "NoOpenTransactionError: selectForUpdateByIds requires an open transaction block; FOR UPDATE outside BEGIN releases locks at statement end",
    );
    this.name = "NoOpenTransactionError";
  }
}

export class MissingLockTargetError extends Error {
  readonly kind = "missing_lock_target" as const;
  readonly missingIds: readonly string[];
  readonly requestedIds: readonly string[];

  constructor(missingIds: readonly LockId[], requestedIds: readonly LockId[]) {
    const missingKeys = missingIds.map(lockIdKey);
    const requestedKeys = requestedIds.map(lockIdKey);
    super(
      `MissingLockTargetError: lock targets not found; missing=[${missingKeys.join(",")}] requested=[${requestedKeys.join(",")}]`,
    );
    this.name = "MissingLockTargetError";
    this.missingIds = missingKeys;
    this.requestedIds = requestedKeys;
  }
}

const IDENT = /^[a-z_][a-z0-9_]*$/;
const LOCK_TIMEOUT = /^[0-9]+(ms|s|min)$/;

function assertIdent(name: string, label: string): string {
  if (!IDENT.test(name)) {
    throw new Error(`${label} must be a lowercase SQL identifier`);
  }
  return name;
}

function bindLockId(id: LockId): string | number {
  return typeof id === "bigint" ? id.toString(10) : id;
}

function isOutsideTransactionBlockError(error: unknown): boolean {
  if (error === null || typeof error !== "object") {
    return false;
  }
  const message = "message" in error ? String((error as { message?: unknown }).message) : "";
  return /transaction block|outside a transaction/i.test(message);
}

/**
 * Fail closed unless the client is inside an explicit open transaction block.
 * PostgreSQL accepts SET LOCAL/set_config(..., true) outside BEGIN with a warning,
 * so that mechanism cannot prove transaction scope. SAVEPOINT, however, is rejected
 * by PostgreSQL unless an explicit transaction block is active. The guard keeps the
 * existing local lock_timeout round-trip inside the savepoint and releases it
 * immediately; it does not acquire application row locks or change domain state.
 */
export async function assertOpenTransactionBlock(client: Queryable): Promise<void> {
  try {
    await client.query(`
      SAVEPOINT cpy_lock_guard;
      SELECT set_config('lock_timeout', current_setting('lock_timeout'), true);
      RELEASE SAVEPOINT cpy_lock_guard
    `);
  } catch (error) {
    if (isOutsideTransactionBlockError(error)) {
      throw new NoOpenTransactionError();
    }
    throw error;
  }
}

/**
 * Lock rows by ID using sequential `SELECT ... WHERE id = $1 FOR UPDATE` in
 * canonical ascending ID order (D-ARCH-051).
 *
 * Contract: lock acquisition order is the ordered ID sequence, not result-row
 * order. A single `WHERE id IN (...) ORDER BY ... FOR UPDATE` does **not**
 * control lock order in PostgreSQL — row locks are taken during the relation
 * scan before ORDER BY — so this helper issues one FOR UPDATE per ID.
 *
 * Must run inside an open transaction on a dedicated client (enforced).
 * Every requested ID must resolve to exactly one row (enforced).
 */
export async function selectForUpdateByIds<T extends pg.QueryResultRow = pg.QueryResultRow>(
  client: Queryable,
  options: SelectForUpdateOptions,
): Promise<pg.QueryResult<T>> {
  if (options.ids.length === 0) {
    throw new Error("selectForUpdateByIds: ids must not be empty");
  }
  await assertOpenTransactionBlock(client);

  const idColumn = assertIdent(options.idColumn ?? "id", "idColumn");
  const orderedIds = applyCanonicalLockOrder(options.ids, options.orderPolicy ?? "normalize");
  const relationSql = quoteQualifiedRelation(options.relation);

  if (options.lockTimeout !== undefined) {
    if (!LOCK_TIMEOUT.test(options.lockTimeout)) {
      throw new Error(`invalid lockTimeout: ${options.lockTimeout}`);
    }
    await client.query(`SET LOCAL lock_timeout = '${options.lockTimeout}'`);
  }

  const rows: T[] = [];
  let fields: pg.FieldDef[] = [];
  let command = "SELECT";
  let oid = 0;

  for (const id of orderedIds) {
    const result = await client.query<T>(
      `
    SELECT *
    FROM ${relationSql}
    WHERE "${idColumn}" = $1
    FOR UPDATE
  `,
      [bindLockId(id)],
    );
    if (result.rowCount !== 1 || result.rows.length !== 1) {
      throw new MissingLockTargetError([id], orderedIds);
    }
    fields = result.fields;
    command = result.command;
    oid = result.oid;
    rows.push(result.rows[0]!);
  }

  return {
    rows,
    rowCount: rows.length,
    command,
    oid,
    fields,
  };
}

/**
 * Observable proof helper: returns true when PostgreSQL reports a lock wait timeout
 * (SQLSTATE 55P03) rather than relying on sleeps as authority.
 */
export function isLockTimeoutError(error: unknown): boolean {
  if (error === null || typeof error !== "object") {
    return false;
  }
  const code = "code" in error ? String((error as { code?: unknown }).code) : "";
  return code === "55P03";
}
