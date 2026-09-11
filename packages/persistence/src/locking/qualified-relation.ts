/**
 * Safe relation identifier for explicit SQL locking helpers.
 * Only schema.table with unquoted lowercase SQL identifiers are accepted
 * to avoid injection via caller-supplied relation names.
 */

const QUALIFIED_RELATION = /^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/;

export type QualifiedRelation = string & { readonly __brand: "QualifiedRelation" };

export function qualifiedRelation(value: string): QualifiedRelation {
  if (!QUALIFIED_RELATION.test(value)) {
    throw new Error(
      `qualifiedRelation: expected schema.table with lowercase SQL identifiers, got ${JSON.stringify(value)}`,
    );
  }
  return value as QualifiedRelation;
}

/** Quote a validated schema.table as "schema"."table" for explicit SQL. */
export function quoteQualifiedRelation(relation: QualifiedRelation): string {
  const [schema, table] = relation.split(".");
  return `"${schema}"."${table}"`;
}

export const CONCURRENCY_PROBE_RELATION = qualifiedRelation("persistence.concurrency_probe");
