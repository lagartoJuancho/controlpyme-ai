/**
 * Deterministic AuditEvent serialization.
 * EP-14-006 — stable key order; validation before parse; no ORM dumps.
 */

import { type MaterialAuditEvent, validateMaterialAuditEvent } from "./audit-event.js";
import { deterministicStringify, isJsonValue } from "./json-value.js";

export type AuditEventWire = MaterialAuditEvent;

/**
 * Serialize a validated material AuditEvent to deterministic JSON text.
 * Key order is lexicographic at every object level.
 */
export function serializeAuditEvent(event: MaterialAuditEvent): string {
  if (!validateMaterialAuditEvent(event)) {
    throw new Error("Cannot serialize invalid MaterialAuditEvent");
  }

  // Drop explicit `undefined` optional fields so in-memory events match JSON wire shape.
  const normalized = JSON.parse(JSON.stringify(event)) as unknown;

  if (!isJsonValue(normalized)) {
    throw new Error("MaterialAuditEvent must be JSON-compatible (no class instances)");
  }

  return deterministicStringify(normalized);
}

/**
 * Parse and validate a material AuditEvent from deterministic JSON text.
 * Rejects telemetry domains and malformed payloads fail-closed.
 */
export function parseAuditEvent(wire: string): MaterialAuditEvent {
  if (typeof wire !== "string" || wire.length === 0) {
    throw new Error("AuditEvent wire must be a non-empty JSON string");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(wire) as unknown;
  } catch {
    throw new Error("AuditEvent wire is not valid JSON");
  }

  if (!validateMaterialAuditEvent(parsed)) {
    throw new Error("AuditEvent wire failed contract validation");
  }

  return parsed;
}

/**
 * Round-trip helper: serialize then parse. Useful for property tests.
 */
export function roundTripAuditEvent(event: MaterialAuditEvent): MaterialAuditEvent {
  return parseAuditEvent(serializeAuditEvent(event));
}

/**
 * True when two JSON texts are equal after deterministic re-stringification.
 */
export function auditSerializationEquals(a: string, b: string): boolean {
  try {
    const left = parseAuditEvent(a);
    const right = parseAuditEvent(b);
    return serializeAuditEvent(left) === serializeAuditEvent(right);
  } catch {
    return false;
  }
}
