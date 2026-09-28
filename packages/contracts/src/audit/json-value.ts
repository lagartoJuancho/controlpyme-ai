/**
 * JSON-compatible semantic values for audit snapshots.
 * EP-14-006 — rejects ORM entity dumps / class instances / `any` financial payloads.
 */

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue = JsonPrimitive | readonly JsonValue[] | JsonObject;

export type JsonObject = { readonly [key: string]: JsonValue };

export function isJsonPrimitive(value: unknown): value is JsonPrimitive {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function isJsonObject(value: JsonValue): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isJsonValue(value: unknown): value is JsonValue {
  if (isJsonPrimitive(value)) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }

  if (typeof value !== "object" || value === null) {
    return false;
  }

  // Reject class instances (ORM entities, Date, Map, etc.)
  if (Object.getPrototypeOf(value) !== Object.prototype) {
    return false;
  }

  // Ignore explicit `undefined` optional fields; they are not part of JSON wire.
  return Object.values(value as Record<string, unknown>).every(
    (child) => child === undefined || isJsonValue(child),
  );
}

/**
 * Deterministic JSON serialization: object keys sorted lexicographically at every level.
 * Arrays preserve order (logical order is semantic).
 */
export function deterministicStringify(value: JsonValue): string {
  return JSON.stringify(sortKeysDeep(value));
}

export function sortKeysDeep(value: JsonValue): JsonValue {
  if (isJsonPrimitive(value)) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }

  // Array.isArray does not narrow readonly arrays away under TS7053; use an explicit JsonObject guard.
  if (!isJsonObject(value)) {
    return value;
  }

  const sorted: Record<string, JsonValue> = {};
  for (const key of Object.keys(value).sort()) {
    const child = value[key];
    if (child !== undefined) {
      sorted[key] = sortKeysDeep(child);
    }
  }
  return sorted;
}
