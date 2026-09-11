/**
 * Optimistic locking compare-and-swap on `row_version` (D-ARCH-049).
 * Boundaries: no financial rules — versioned UPDATE only.
 */
import type { Queryable } from "./transaction.js";
import { quoteQualifiedRelation, type QualifiedRelation } from "./qualified-relation.js";

export type OptimisticLockConflict = {
  readonly kind: "optimistic_lock_conflict";
  readonly expectedVersion: number;
};

export type OptimisticLockUpdated = {
  readonly kind: "updated";
  readonly newVersion: number;
  readonly row: Record<string, unknown>;
};

export type OptimisticUpdateResult = OptimisticLockUpdated | OptimisticLockConflict;

export type OptimisticUpdateOptions = {
  readonly relation: QualifiedRelation;
  readonly id: string;
  readonly expectedVersion: number;
  /**
   * Extra SET assignments excluding row_version.
   * Placeholders must be numbered starting at $3 (id=$1, expectedVersion=$2).
   * Example: `"label" = $3`
   */
  readonly assignmentsSql: string;
  readonly assignmentParams?: readonly unknown[];
  readonly idColumn?: string;
  readonly versionColumn?: string;
};

const IDENT = /^[a-z_][a-z0-9_]*$/;

function assertIdent(name: string, label: string): string {
  if (!IDENT.test(name)) {
    throw new Error(`${label} must be a lowercase SQL identifier`);
  }
  return name;
}

/**
 * Conditionally update a row when `row_version` still matches `expectedVersion`.
 * On success increments version by 1. On mismatch returns an explicit conflict
 * (never a silent no-op success).
 */
export async function updateWithExpectedRowVersion(
  client: Queryable,
  options: OptimisticUpdateOptions,
): Promise<OptimisticUpdateResult> {
  if (!Number.isInteger(options.expectedVersion) || options.expectedVersion < 1) {
    throw new Error("expectedVersion must be an integer >= 1");
  }
  const idColumn = assertIdent(options.idColumn ?? "id", "idColumn");
  const versionColumn = assertIdent(options.versionColumn ?? "row_version", "versionColumn");
  const relationSql = quoteQualifiedRelation(options.relation);
  const params: unknown[] = [
    options.id,
    options.expectedVersion,
    ...(options.assignmentParams ?? []),
  ];

  const sql = `
    UPDATE ${relationSql}
    SET ${options.assignmentsSql},
        "${versionColumn}" = "${versionColumn}" + 1
    WHERE "${idColumn}" = $1
      AND "${versionColumn}" = $2
    RETURNING *
  `;

  const result = await client.query(sql, params);
  if (result.rowCount === 0 || result.rows.length === 0) {
    return {
      kind: "optimistic_lock_conflict",
      expectedVersion: options.expectedVersion,
    };
  }

  const row = result.rows[0] as Record<string, unknown>;
  const newVersionRaw = row[versionColumn];
  const newVersion =
    typeof newVersionRaw === "number"
      ? newVersionRaw
      : typeof newVersionRaw === "string"
        ? Number.parseInt(newVersionRaw, 10)
        : Number.NaN;
  if (!Number.isInteger(newVersion)) {
    throw new Error(`updateWithExpectedRowVersion: invalid returned ${versionColumn}`);
  }

  return {
    kind: "updated",
    newVersion,
    row,
  };
}
