import sharedAuditEvents from "./audit-events.json" with { type: "json" };

type SharedAuditEvents = {
  categories: readonly [
    "document_lifecycle",
    "evidence_storage",
    "evidence_access",
    "extraction",
    "review",
    "financial_movement",
    "reconciliation",
    "security",
    "system",
  ];
  actorTypes: readonly ["user", "system", "worker", "provider", "unknown"];
  severities: readonly ["info", "notice", "warning", "critical"];
  events: readonly [
    "source_document_registered",
    "source_document_validation_failed",
    "source_document_processing_status_changed",
    "source_document_soft_deleted",
    "source_document_visibility_restricted",
    "evidence_object_stored",
    "evidence_storage_failed",
    "evidence_access_requested",
    "evidence_access_granted",
    "evidence_access_denied",
    "extraction_requested",
    "document_understanding_completed",
    "document_understanding_failed",
    "structured_extraction_completed",
    "structured_extraction_failed",
    "extraction_result_normalized",
    "review_required",
    "review_recommended",
    "review_decision_confirmed",
    "review_decision_rejected",
    "review_correction_applied",
    "financial_movement_created",
    "financial_movement_updated",
    "financial_movement_voided",
    "reconciliation_proposed",
    "reconciliation_accepted",
    "reconciliation_rejected",
    "reconciliation_reversed",
    "active_context_resolved",
    "active_context_unavailable",
    "company_scope_access_denied",
    "unsupported_client_scope_rejected",
    "provider_call_failed",
    "background_job_failed",
    "deployment_completed",
    "configuration_changed",
  ];
  categoryByEvent: Record<string, string>;
  severityByEvent: Record<string, string>;
  businessCriticalEvents: readonly string[];
  labels: Record<string, string>;
  descriptions: Record<string, string>;
};

const typedAuditEvents = sharedAuditEvents as unknown as SharedAuditEvents;

export const auditEventCategories = typedAuditEvents.categories;
export type AuditEventCategory = (typeof auditEventCategories)[number];

export const auditEventActorTypes = typedAuditEvents.actorTypes;
export type AuditEventActorType = (typeof auditEventActorTypes)[number];

export const auditEventSeverities = typedAuditEvents.severities;
export type AuditEventSeverity = (typeof auditEventSeverities)[number];

export const auditEvents = typedAuditEvents.events;
export type AuditEventName = (typeof auditEvents)[number];

export const auditEventCategoryByEvent = typedAuditEvents.categoryByEvent as Record<
  AuditEventName,
  AuditEventCategory
>;

export const auditEventSeverityByEvent = typedAuditEvents.severityByEvent as Record<
  AuditEventName,
  AuditEventSeverity
>;

export const businessCriticalAuditEvents = typedAuditEvents.businessCriticalEvents as readonly AuditEventName[];

export const auditEventCategoryLabels = {
  document_lifecycle: "Document lifecycle",
  evidence_storage: "Evidence storage",
  evidence_access: "Evidence access",
  extraction: "Extraction",
  review: "Review",
  financial_movement: "Financial movement",
  reconciliation: "Reconciliation",
  security: "Security",
  system: "System",
} satisfies Record<AuditEventCategory, string>;

export const auditEventSeverityLabels = {
  info: "Info",
  notice: "Notice",
  warning: "Warning",
  critical: "Critical",
} satisfies Record<AuditEventSeverity, string>;

export const auditEventActorTypeLabels = {
  user: "User",
  system: "System",
  worker: "Worker",
  provider: "Provider",
  unknown: "Unknown",
} satisfies Record<AuditEventActorType, string>;

export const auditEventLabels = typedAuditEvents.labels as Record<AuditEventName, string>;

export const auditEventDescriptions = typedAuditEvents.descriptions as Record<AuditEventName, string>;
