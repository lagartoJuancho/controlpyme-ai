/**
 * Financial Audit — Semantic snapshot contracts.
 * EP-14-006, D-ARCH-080, D-ARCH-081.
 *
 * Stores before/after state of material fields, not indiscriminate table dumps.
 * Each snapshot has a schema version for evolution (e.g., "sale.material.v1").
 */

export interface SemanticSnapshot<T = unknown> {
  readonly schema_version: string;
  readonly data: T;
}

export interface BeforeAfterSnapshot<T = unknown> {
  readonly before: SemanticSnapshot<T> | null;
  readonly after: SemanticSnapshot<T> | null;
}

export function validateSchemaVersion(version: unknown): version is string {
  if (typeof version !== "string") {
    return false;
  }

  const pattern = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*\.v\d+$/;
  return pattern.test(version);
}

export function validateSemanticSnapshot(snapshot: unknown): snapshot is SemanticSnapshot {
  if (typeof snapshot !== "object" || snapshot === null) {
    return false;
  }

  const s = snapshot as Record<string, unknown>;

  if (!validateSchemaVersion(s["schema_version"])) {
    return false;
  }

  if (s["data"] === undefined) {
    return false;
  }

  return true;
}

export function validateBeforeAfterSnapshot(snapshot: unknown): snapshot is BeforeAfterSnapshot {
  if (typeof snapshot !== "object" || snapshot === null) {
    return false;
  }

  const s = snapshot as Record<string, unknown>;

  if (s["before"] !== null && !validateSemanticSnapshot(s["before"])) {
    return false;
  }

  if (s["after"] !== null && !validateSemanticSnapshot(s["after"])) {
    return false;
  }

  if (s["before"] === null && s["after"] === null) {
    return false;
  }

  return true;
}

export function parseSchemaVersion(version: string): {
  domain: string;
  name: string;
  version: number;
} | null {
  const pattern = /^([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)\.v(\d+)$/;
  const match = version.match(pattern);

  if (!match) {
    return null;
  }

  return {
    domain: match[1]!,
    name: match[2]!,
    version: parseInt(match[3]!, 10),
  };
}
