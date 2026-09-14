/**
 * Canonical / deterministic lock ordering (D-ARCH-051).
 * Boundaries: no financial rules — sorts lock target IDs only.
 */

export type LockId = string | number | bigint;

export type CanonicalLockOrderPolicy = "normalize" | "reject";

export class NonCanonicalLockOrderError extends Error {
  readonly kind = "non_canonical_lock_order" as const;
  readonly received: readonly string[];
  readonly expected: readonly string[];

  constructor(received: readonly LockId[], expected: readonly LockId[]) {
    const receivedKeys = received.map(lockIdKey);
    const expectedKeys = expected.map(lockIdKey);
    super(
      `NonCanonicalLockOrderError: lock IDs must be requested in canonical order; received=[${receivedKeys.join(",")}] expected=[${expectedKeys.join(",")}]`,
    );
    this.name = "NonCanonicalLockOrderError";
    this.received = receivedKeys;
    this.expected = expectedKeys;
  }
}

export class MixedLockIdTypeError extends Error {
  readonly kind = "mixed_lock_id_types" as const;
  readonly types: readonly string[];

  constructor(types: readonly string[]) {
    super(
      `MixedLockIdTypeError: lock ID batch must be homogeneous typeof; received types=[${types.join(",")}]`,
    );
    this.name = "MixedLockIdTypeError";
    this.types = types;
  }
}

export function lockIdKey(id: LockId): string {
  return typeof id === "bigint" ? id.toString(10) : String(id);
}

function assertHomogeneousLockIdTypes(ids: readonly LockId[]): void {
  if (ids.length <= 1) {
    return;
  }
  const types = new Set(ids.map((id) => typeof id));
  if (types.size > 1) {
    throw new MixedLockIdTypeError([...types].sort());
  }
}

/**
 * Compare within a homogeneous batch only.
 * bigint/number use numeric order; string uses localeCompare on decimal/text keys.
 * Mixed typeof is rejected before sort so equivalent IDs cannot diverge across callers.
 */
function compareLockIds(a: LockId, b: LockId): number {
  if (typeof a === "bigint" && typeof b === "bigint") {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  if (typeof a === "number" && typeof b === "number") {
    return a === b ? 0 : a < b ? -1 : 1;
  }
  return lockIdKey(a).localeCompare(lockIdKey(b), "en");
}

/**
 * Returns lock IDs in deterministic ascending order.
 * Duplicate IDs are collapsed (first occurrence wins after sort key).
 * Fail closed when a batch mixes string/number/bigint typeof values.
 */
export function canonicalLockOrder<T extends LockId>(ids: readonly T[]): T[] {
  assertHomogeneousLockIdTypes(ids);
  const unique = new Map<string, T>();
  for (const id of ids) {
    const key = lockIdKey(id);
    if (!unique.has(key)) {
      unique.set(key, id);
    }
  }
  return [...unique.values()].sort(compareLockIds);
}

export function isCanonicalLockOrder(ids: readonly LockId[]): boolean {
  const canonical = canonicalLockOrder(ids);
  if (canonical.length !== ids.length) {
    return false;
  }
  return ids.every((id, index) => lockIdKey(id) === lockIdKey(canonical[index]!));
}

/**
 * Apply lock-order policy before acquiring multi-row locks.
 * - `normalize` (default): always return canonical order (callers may pass any order).
 * - `reject`: throw NonCanonicalLockOrderError when input is not already canonical.
 */
export function applyCanonicalLockOrder<T extends LockId>(
  ids: readonly T[],
  policy: CanonicalLockOrderPolicy = "normalize",
): T[] {
  const ordered = canonicalLockOrder(ids);
  if (policy === "reject" && !isCanonicalLockOrder(ids)) {
    throw new NonCanonicalLockOrderError(ids, ordered);
  }
  return ordered;
}
