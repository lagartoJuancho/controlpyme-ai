/**
 * Pessimistic locking via explicit `SELECT ... FOR UPDATE` (D-ARCH-050 / D-ARCH-332).
 * Multi-lock acquisition always goes through canonical ID order (D-ARCH-051).
 * Boundaries: no financial / allocation rules.
 */
import type pg from "pg";
import {
  applyCanonicalLockOrder,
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

/**
 * Lock rows by ID using sequential `SELECT ... WHERE id = $1 FOR UPDATE` in
 * canonical ascending ID order (D-ARCH-051).
 *
 * Contract: lock acquisition order is the ordered ID sequence, not result-row
 * order. A single `WHERE id IN (...) ORDER BY ... FOR UPDATE` does **not**
 * control lock order in PostgreSQL — row locks are taken during the relation
 * scan before ORDER BY — so this helper issues one FOR UPDATE per ID.
 *
 * Must run inside an open transaction on a dedicated client.
 */
export async function selectForUpdateByIds<T extends pg.QueryResultRow = pg.QueryResultRow>(
  client: Queryable,
  options: SelectForUpdateOptions,
): Promise<pg.QueryResult<T>> {
  if (options.ids.length === 0) {
    throw new Error("selectForUpdateByIds: ids must not be empty");
  }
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
    fields = result.fields;
    command = result.command;
    oid = result.oid;
    rows.push(...result.rows);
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
