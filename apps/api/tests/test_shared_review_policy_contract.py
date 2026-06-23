import json
from pathlib import Path
from typing import Any

EXPECTED_RECOMMENDATION_LEVELS = [
    "auto_process_candidate",
    "review_recommended",
    "review_required",
]
EXPECTED_REVIEW_REASONS = [
    "low_confidence",
    "medium_confidence",
    "missing_mandatory_field",
    "unsupported_document_type",
    "unsupported_invoice_fiscal_type",
    "conflicting_extracted_values",
    "ambiguous_business_critical_classification",
    "duplicate_looking_document",
    "source_evidence_contradiction",
    "unclear_movement_direction",
    "ambiguous_tax_treatment",
    "ambiguous_iva_treatment",
    "ambiguous_commission_treatment",
    "ambiguous_partner_treatment",
    "provider_warning_blocking",
]
EXPECTED_BLOCKING_REASONS = set(EXPECTED_REVIEW_REASONS) - {"medium_confidence"}
EXPECTED_MANDATORY_FIELD_GROUPS = {
    "invoice_identity",
    "invoice_counterparty",
    "invoice_amounts",
    "invoice_tax_summary",
    "movement_direction",
    "payment_reference",
    "partner_operation_context",
}
EXPECTED_EXTRACTION_RESULT_INPUTS = {
    "overallConfidence",
    "fields[].confidence",
    "missingFields",
    "conflicts",
    "warnings[].severity",
    "documentType",
    "invoiceFiscalType",
}
PROVIDER_SPECIFIC_TERMS = {"mistral", "gemini", "openai", "textract", "document_ai"}


def read_shared_review_policy() -> dict[str, Any]:
    repository_root = Path(__file__).resolve().parents[3]
    shared_review_policy_path = repository_root / "packages/shared/src/review-policy.json"
    return json.loads(shared_review_policy_path.read_text(encoding="utf-8"))


def test_review_policy_shared_contract_matches_dec_012_thresholds_and_reasons() -> None:
    review_policy = read_shared_review_policy()

    assert review_policy["recommendationLevels"] == EXPECTED_RECOMMENDATION_LEVELS
    assert review_policy["reasonSeverities"] == ["blocking", "non_blocking"]

    thresholds = review_policy["confidenceThresholds"]
    assert thresholds["auto_process_candidate"] == {"minInclusive": 0.95}
    assert thresholds["review_recommended"] == {
        "minInclusive": 0.9,
        "maxExclusive": 0.95,
    }
    assert thresholds["review_required"] == {"maxExclusive": 0.9}

    assert review_policy["reviewReasons"] == EXPECTED_REVIEW_REASONS
    assert "auto_approved" not in review_policy["recommendationLevels"]
    assert "approved" not in review_policy["recommendationLevels"]


def test_review_policy_shared_contract_keeps_required_vocabularies_generic() -> None:
    review_policy = read_shared_review_policy()

    review_reasons = set(review_policy["reviewReasons"])
    mandatory_field_groups = set(review_policy["mandatoryFieldGroups"])
    extraction_result_inputs = set(review_policy["extractionResultInputs"])

    assert EXPECTED_BLOCKING_REASONS <= review_reasons
    assert "medium_confidence" in review_reasons
    assert EXPECTED_MANDATORY_FIELD_GROUPS <= mandatory_field_groups
    assert EXPECTED_EXTRACTION_RESULT_INPUTS <= extraction_result_inputs

    serialized_policy = json.dumps(review_policy).lower()
    assert not any(provider_term in serialized_policy for provider_term in PROVIDER_SPECIFIC_TERMS)
