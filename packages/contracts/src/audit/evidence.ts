/**
 * Financial Audit — Evidence identity contracts.
 * EP-14-006, D-ARCH-088, D-ARCH-089, D-ARCH-090, D-ARCH-091.
 *
 * Evidence has its own identity and can reference other artifacts without duplicating bytes.
 * Different types represent different sources of information.
 * Contradictory evidence is preserved, not overwritten.
 */

export const evidenceTypes = [
  "USER_INPUT",
  "MESSAGE",
  "DOCUMENT",
  "EXTERNAL_RECORD",
  "OCR_RESULT",
  "TRANSCRIPT",
  "HUMAN_CONFIRMATION",
  "SYSTEM_DERIVATION",
] as const;

export type EvidenceType = (typeof evidenceTypes)[number];

export interface EvidenceIdentity {
  readonly id: string;
  readonly type: EvidenceType;
  readonly created_at: string;
}

export interface EvidenceReference {
  readonly evidence_id: string;
  readonly artifact_type?: string;
  readonly artifact_id?: string;
  readonly artifact_sha256?: string;
}

export interface TypedEvidenceLink {
  readonly evidence_id: string;
  readonly purpose: string;
  readonly field_path?: string;
}

export function validateEvidenceIdentity(evidence: unknown): evidence is EvidenceIdentity {
  if (typeof evidence !== "object" || evidence === null) {
    return false;
  }

  const e = evidence as Record<string, unknown>;

  if (typeof e["id"] !== "string" || e["id"].length === 0) {
    return false;
  }

  if (typeof e["type"] !== "string" || !evidenceTypes.includes(e["type"] as EvidenceType)) {
    return false;
  }

  if (typeof e["created_at"] !== "string") {
    return false;
  }

  try {
    const date = new Date(e["created_at"]);
    if (isNaN(date.getTime())) {
      return false;
    }
  } catch {
    return false;
  }

  return true;
}

export function validateEvidenceReference(reference: unknown): reference is EvidenceReference {
  if (typeof reference !== "object" || reference === null) {
    return false;
  }

  const r = reference as Record<string, unknown>;

  if (typeof r["evidence_id"] !== "string" || r["evidence_id"].length === 0) {
    return false;
  }

  if (r["artifact_type"] !== undefined && typeof r["artifact_type"] !== "string") {
    return false;
  }

  if (r["artifact_id"] !== undefined && typeof r["artifact_id"] !== "string") {
    return false;
  }

  if (
    r["artifact_sha256"] !== undefined &&
    (typeof r["artifact_sha256"] !== "string" || !/^[a-f0-9]{64}$/i.test(r["artifact_sha256"]))
  ) {
    return false;
  }

  return true;
}

export function validateTypedEvidenceLink(link: unknown): link is TypedEvidenceLink {
  if (typeof link !== "object" || link === null) {
    return false;
  }

  const l = link as Record<string, unknown>;

  if (typeof l["evidence_id"] !== "string" || l["evidence_id"].length === 0) {
    return false;
  }

  if (typeof l["purpose"] !== "string" || l["purpose"].length === 0) {
    return false;
  }

  if (l["field_path"] !== undefined && typeof l["field_path"] !== "string") {
    return false;
  }

  return true;
}
