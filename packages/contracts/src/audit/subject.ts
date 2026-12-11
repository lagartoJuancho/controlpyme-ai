/**
 * Financial Audit — Typed subject/reference contracts.
 * EP-14-006, D-AUD-017.
 *
 * Type-safe references to domain objects in audit events.
 * Known subject taxonomy from baseline; extensible via well-formed identifiers
 * without financial `any` or ORM entity dumps.
 */

/** Material subjects that must be able to show relevant history (D-AUD-017+). */
export const knownAuditSubjectTypes = [
  "sale",
  "invoice",
  "collection",
  "expense",
  "payment",
  "cash_movement",
  "commission",
  "tax_obligation",
  "partner_withdrawal",
  "partner_reimbursement",
  "reconciliation",
  "document",
  "ai_proposal",
  "allocation",
  "economic_adjustment",
  "refund",
  "monetary_reversal",
  "cash_adjustment",
  "financial_account",
  "customer",
  "supplier",
  "seller",
  "partner",
  "party",
  "user",
  "workspace",
  "config",
] as const;

export type KnownAuditSubjectType = (typeof knownAuditSubjectTypes)[number];

/**
 * Subject type: known taxonomy, or a future well-formed identifier.
 * Runtime validation enforces the identifier grammar; TypeScript favors known types.
 */
export type AuditSubjectType = KnownAuditSubjectType | (string & {});

export interface SubjectReference {
  readonly subject_type: AuditSubjectType;
  readonly subject_id: string;
  readonly workspace_id: string;
}

const SUBJECT_TYPE_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;

export function isKnownAuditSubjectType(value: string): value is KnownAuditSubjectType {
  return (knownAuditSubjectTypes as readonly string[]).includes(value);
}

export function validateAuditSubjectType(value: unknown): value is AuditSubjectType {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  return SUBJECT_TYPE_PATTERN.test(value);
}

export function validateSubjectReference(subject: unknown): subject is SubjectReference {
  if (typeof subject !== "object" || subject === null) {
    return false;
  }

  const s = subject as Record<string, unknown>;

  if (!validateAuditSubjectType(s["subject_type"])) {
    return false;
  }

  if (typeof s["subject_id"] !== "string" || s["subject_id"].length === 0) {
    return false;
  }

  if (typeof s["workspace_id"] !== "string" || s["workspace_id"].length === 0) {
    return false;
  }

  return true;
}

export function subjectEquals(a: SubjectReference, b: SubjectReference): boolean {
  return (
    a.subject_type === b.subject_type &&
    a.subject_id === b.subject_id &&
    a.workspace_id === b.workspace_id
  );
}

export function formatSubjectReference(subject: SubjectReference): string {
  return `${subject.workspace_id}:${subject.subject_type}:${subject.subject_id}`;
}

export function parseSubjectReference(formatted: string): SubjectReference | null {
  const parts = formatted.split(":");
  if (parts.length !== 3) {
    return null;
  }

  const [workspace_id, subject_type, subject_id] = parts;

  if (!workspace_id || !subject_type || !subject_id) {
    return null;
  }

  if (!validateAuditSubjectType(subject_type)) {
    return null;
  }

  return { workspace_id, subject_type, subject_id };
}
