import json
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

REQUIRED_EXTRACTION_RESULT_KEYS = {
    "schemaVersion",
    "sourceDocumentId",
    "sourceEvidence",
    "documentType",
    "overallConfidence",
    "fields",
    "warnings",
    "conflicts",
    "missingFields",
    "provider",
    "rawOutputReference",
    "extractedAt",
}

REQUIRED_FIELD_KEYS = {"key", "value", "confidence", "status"}
REQUIRED_PROVIDER_KEYS = {"providerName", "modelName"}
FORBIDDEN_KEYS = {
    "bytes",
    "fileBytes",
    "signedUrl",
    "signedURL",
    "previewUrl",
    "storageKey",
    "storage_key",
    "rawProviderPayload",
    "providerRawPayload",
}
FIELD_STATUSES = {"extracted", "missing", "conflicting", "unsupported", "unknown"}


def repository_root() -> Path:
    return Path(__file__).resolve().parents[3]


def read_shared_json(path: str) -> Any:
    return json.loads((repository_root() / path).read_text(encoding="utf-8"))


def walk_mapping_keys(value: Any) -> Iterable[str]:
    if isinstance(value, Mapping):
        for key, nested_value in value.items():
            yield str(key)
            yield from walk_mapping_keys(nested_value)
    elif isinstance(value, list):
        for item in value:
            yield from walk_mapping_keys(item)


def assert_confidence(value: Any) -> None:
    assert value is None or isinstance(value, int | float)
    if value is not None:
        assert 0 <= value <= 1


def test_extraction_result_examples_match_shared_contract() -> None:
    examples = read_shared_json("packages/shared/src/extraction-results.examples.json")
    document_types = read_shared_json("packages/shared/src/document-types.json")

    valid_document_types = set(document_types["documentTypes"])
    valid_invoice_fiscal_types = set(document_types["invoiceFiscalTypes"])

    assert examples
    for example in examples:
        assert set(example) >= REQUIRED_EXTRACTION_RESULT_KEYS
        assert example["schemaVersion"] == "extraction_result.v1"
        assert example["documentType"] is None or example["documentType"] in valid_document_types
        assert (
            example.get("invoiceFiscalType") is None
            or example["invoiceFiscalType"] in valid_invoice_fiscal_types
        )
        assert_confidence(example["overallConfidence"])

        source_evidence = example["sourceEvidence"]
        assert source_evidence["sourceDocumentId"] == example["sourceDocumentId"]
        assert source_evidence["objectId"]
        assert source_evidence["objectRole"]

        provider = example["provider"]
        assert set(provider) >= REQUIRED_PROVIDER_KEYS
        assert provider["providerName"]
        assert provider["modelName"]

        for field in example["fields"]:
            assert set(field) >= REQUIRED_FIELD_KEYS
            assert field["status"] in FIELD_STATUSES
            assert_confidence(field["confidence"])
            for candidate in field.get("candidates", []):
                assert_confidence(candidate["confidence"])

        for conflict in example["conflicts"]:
            assert conflict["fieldKey"]
            assert conflict["candidates"]
            for candidate in conflict["candidates"]:
                assert_confidence(candidate["confidence"])

        assert not (set(walk_mapping_keys(example)) & FORBIDDEN_KEYS)
