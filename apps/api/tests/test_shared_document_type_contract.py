import json
from pathlib import Path

from controlpyme_api.models.enums import EvidenceTypeHint


def read_shared_document_types() -> dict[str, list[str]]:
    repository_root = Path(__file__).resolve().parents[3]
    shared_document_types_path = repository_root / "packages/shared/src/document-types.json"
    return json.loads(shared_document_types_path.read_text(encoding="utf-8"))


def test_api_evidence_type_hint_enum_matches_shared_contract() -> None:
    shared_document_types = read_shared_document_types()

    assert [hint.value for hint in EvidenceTypeHint] == shared_document_types["evidenceTypeHints"]


def test_document_type_vocabulary_is_distinct_from_evidence_type_hints() -> None:
    shared_document_types = read_shared_document_types()

    evidence_type_hints = set(shared_document_types["evidenceTypeHints"])
    document_types = set(shared_document_types["documentTypes"])

    assert "invoice" in evidence_type_hints
    assert "invoice" not in document_types
    assert {"issued_invoice", "received_invoice"}.issubset(document_types)
    assert evidence_type_hints != document_types
