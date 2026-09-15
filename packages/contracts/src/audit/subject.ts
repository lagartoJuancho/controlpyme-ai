/**
 * Financial Audit — Typed subject/reference contracts.
 * EP-14-006.
 *
 * Provides type-safe references to domain objects in audit events.
 * Each subject has a type and ID, allowing precise reconstruction of what was affected.
 */

export interface SubjectReference {
  readonly subject_type: string;
  readonly subject_id: string;
  readonly workspace_id: string;
}

export function validateSubjectReference(subject: unknown): subject is SubjectReference {
  if (typeof subject !== "object" || subject === null) {
    return false;
  }

  const s = subject as Record<string, unknown>;

  if (typeof s["subject_type"] !== "string" || s["subject_type"].length === 0) {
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

  return { workspace_id, subject_type, subject_id };
}
