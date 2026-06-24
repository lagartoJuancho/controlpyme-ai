import json
from pathlib import Path
from typing import Any

REQUIRED_CATEGORIES = {
    "document_lifecycle",
    "evidence_storage",
    "evidence_access",
    "extraction",
    "review",
    "financial_movement",
    "reconciliation",
    "security",
    "system",
}
REQUIRED_SEVERITIES = {"info", "notice", "warning", "critical"}
REQUIRED_ACTOR_TYPES = {"user", "system", "worker", "provider", "unknown"}
REQUIRED_EVENTS = {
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
}
REQUIRED_BUSINESS_CRITICAL_EVENTS = {
    "source_document_soft_deleted",
    "source_document_visibility_restricted",
    "evidence_access_denied",
    "review_decision_confirmed",
    "review_decision_rejected",
    "review_correction_applied",
    "financial_movement_created",
    "financial_movement_updated",
    "financial_movement_voided",
    "reconciliation_accepted",
    "reconciliation_rejected",
    "reconciliation_reversed",
    "configuration_changed",
}
PROVIDER_SPECIFIC_TERMS = {"gemini", "mistral", "openai", "anthropic", "r2", "s3"}
PREMATURE_ACCOUNTING_TERMS = {
    "official_accounting",
    "accounting_entry_posted",
    "journal_entry_posted",
    "ledger_posted",
    "tax_filing_submitted",
    "vat_book_posted",
}
REQUIRED_TYPESCRIPT_EXPORTS = {
    "auditEventCategories",
    "auditEvents",
    "auditEventActorTypes",
    "auditEventSeverities",
    "auditEventCategoryByEvent",
    "auditEventSeverityByEvent",
    "auditEventLabels",
    "auditEventDescriptions",
    "businessCriticalAuditEvents",
}


def repository_root() -> Path:
    return Path(__file__).resolve().parents[3]


def read_shared_audit_events() -> dict[str, Any]:
    audit_events_path = repository_root() / "packages/shared/src/audit-events.json"
    return json.loads(audit_events_path.read_text(encoding="utf-8"))


def test_audit_event_shared_contract_contains_required_vocabularies() -> None:
    audit_events = read_shared_audit_events()

    assert REQUIRED_CATEGORIES <= set(audit_events["categories"])
    assert REQUIRED_EVENTS <= set(audit_events["events"])
    assert REQUIRED_SEVERITIES == set(audit_events["severities"])
    assert REQUIRED_ACTOR_TYPES == set(audit_events["actorTypes"])


def test_audit_event_shared_contract_maps_every_event_to_category_and_severity() -> None:
    audit_events = read_shared_audit_events()
    events = set(audit_events["events"])
    categories = set(audit_events["categories"])
    severities = set(audit_events["severities"])

    assert set(audit_events["categoryByEvent"]) == events
    assert set(audit_events["severityByEvent"]) == events
    assert set(audit_events["labels"]) == events
    assert set(audit_events["descriptions"]) == events

    assert set(audit_events["categoryByEvent"].values()) <= categories
    assert set(audit_events["severityByEvent"].values()) <= severities

    for event in events:
        assert audit_events["labels"][event]
        assert audit_events["descriptions"][event]


def test_business_critical_audit_events_are_existing_events() -> None:
    audit_events = read_shared_audit_events()
    events = set(audit_events["events"])
    business_critical_events = set(audit_events["businessCriticalEvents"])

    assert REQUIRED_BUSINESS_CRITICAL_EVENTS <= business_critical_events
    assert business_critical_events <= events


def test_audit_event_contract_avoids_provider_specific_and_premature_accounting_names() -> None:
    serialized_contract = json.dumps(read_shared_audit_events()).lower()

    assert not any(term in serialized_contract for term in PROVIDER_SPECIFIC_TERMS)
    assert not any(term in serialized_contract for term in PREMATURE_ACCOUNTING_TERMS)


def test_audit_event_severity_is_distinct_from_review_policy_severity() -> None:
    audit_events = read_shared_audit_events()

    assert set(audit_events["severities"]) == REQUIRED_SEVERITIES
    assert "blocking" not in audit_events["severities"]
    assert "non_blocking" not in audit_events["severities"]


def test_audit_event_typescript_exports_expected_contract_objects() -> None:
    index_path = repository_root() / "packages/shared/src/index.ts"
    audit_events_ts_path = repository_root() / "packages/shared/src/audit-events.ts"
    exported_surface = (
        index_path.read_text(encoding="utf-8")
        + "\n"
        + audit_events_ts_path.read_text(encoding="utf-8")
    )

    for exported_name in REQUIRED_TYPESCRIPT_EXPORTS:
        assert exported_name in exported_surface
