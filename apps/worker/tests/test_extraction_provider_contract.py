from dataclasses import asdict, fields
from typing import Any
from uuid import UUID, uuid4

from controlpyme_worker.extraction.providers import (
    EXTRACTION_RESULT_SCHEMA_VERSION,
    DocumentUnderstandingBlock,
    DocumentUnderstandingOutput,
    DocumentUnderstandingPage,
    DocumentUnderstandingProvider,
    DocumentUnderstandingProviderResult,
    DocumentUnderstandingRequest,
    ExtractionEvidenceInput,
    ProviderError,
    ProviderErrorCode,
    ProviderMetadata,
    ProviderResultStatus,
    StructuredExtractionProvider,
    StructuredExtractionProviderResult,
    StructuredExtractionRequest,
)


class FakeDocumentUnderstandingProvider:
    def analyze_document(
        self,
        request: DocumentUnderstandingRequest,
    ) -> DocumentUnderstandingProviderResult:
        output = DocumentUnderstandingOutput(
            pages=[
                DocumentUnderstandingPage(
                    page_number=1,
                    text="Factura A total 121000",
                    blocks=[
                        DocumentUnderstandingBlock(
                            text="Factura A",
                            block_type="heading",
                            page_number=1,
                        )
                    ],
                )
            ],
            text="Factura A total 121000",
        )
        return DocumentUnderstandingProviderResult(
            status=ProviderResultStatus.SUCCESS,
            provider_metadata=request.provider_metadata,
            source_document_id=request.evidence.source_document_id,
            source_document_object_id=request.evidence.source_document_object_id,
            output=output,
        )


class FakeStructuredExtractionProvider:
    def extract_structured_data(
        self,
        request: StructuredExtractionRequest,
    ) -> StructuredExtractionProviderResult:
        return StructuredExtractionProviderResult(
            status=ProviderResultStatus.SUCCESS,
            provider_metadata=request.provider_metadata,
            source_document_id=request.evidence.source_document_id,
            source_document_object_id=request.evidence.source_document_object_id,
            extraction_result={
                "schemaVersion": EXTRACTION_RESULT_SCHEMA_VERSION,
                "sourceDocumentId": str(request.evidence.source_document_id),
                "sourceEvidence": {
                    "sourceDocumentId": str(request.evidence.source_document_id),
                    "objectId": str(request.evidence.source_document_object_id),
                    "objectRole": "original",
                },
                "documentType": "received_invoice",
                "invoiceFiscalType": "factura_a",
                "overallConfidence": 0.96,
                "fields": [],
                "warnings": [],
                "conflicts": [],
                "missingFields": [],
                "provider": {
                    "providerName": request.provider_metadata.provider_name,
                    "modelName": request.provider_metadata.model_name,
                    "promptVersion": request.provider_metadata.prompt_version,
                    "adapterVersion": request.provider_metadata.adapter_version,
                    "startedAt": request.provider_metadata.started_at,
                    "completedAt": request.provider_metadata.completed_at,
                },
                "rawOutputReference": None,
                "extractedAt": "2026-06-23T08:00:05.000Z",
            },
        )


def build_provider_metadata() -> ProviderMetadata:
    return ProviderMetadata(
        provider_name="fake_provider",
        model_name="fake-model",
        prompt_version="manual-upload-extraction-v1",
        adapter_version="contract-test",
        started_at="2026-06-23T08:00:00.000Z",
        completed_at="2026-06-23T08:00:05.000Z",
    )


def build_evidence_input(
    *,
    source_document_id: UUID | None = None,
    source_document_object_id: UUID | None = None,
) -> ExtractionEvidenceInput:
    return ExtractionEvidenceInput(
        source_document_id=source_document_id or uuid4(),
        source_document_object_id=source_document_object_id or uuid4(),
        original_filename="factura-a.pdf",
        content_type="application/pdf",
        file_size_bytes=12345,
        evidence_type_hint="invoice",
        content=b"pdf bytes",
    )


def walk_keys(value: Any) -> set[str]:
    if isinstance(value, dict):
        return {str(key) for key in value} | {
            nested_key for nested_value in value.values() for nested_key in walk_keys(nested_value)
        }
    if isinstance(value, list):
        return {nested_key for item in value for nested_key in walk_keys(item)}
    return set()


def test_fake_document_understanding_provider_satisfies_protocol() -> None:
    provider: DocumentUnderstandingProvider = FakeDocumentUnderstandingProvider()
    evidence = build_evidence_input()
    request = DocumentUnderstandingRequest(
        evidence=evidence,
        provider_metadata=build_provider_metadata(),
    )

    result = provider.analyze_document(request)

    assert result.status == ProviderResultStatus.SUCCESS
    assert result.output is not None
    assert result.output.text == "Factura A total 121000"


def test_fake_structured_extraction_provider_satisfies_protocol() -> None:
    provider: StructuredExtractionProvider = FakeStructuredExtractionProvider()
    evidence = build_evidence_input()
    request = StructuredExtractionRequest(
        evidence=evidence,
        provider_metadata=build_provider_metadata(),
    )

    result = provider.extract_structured_data(request)

    assert result.status == ProviderResultStatus.SUCCESS
    assert result.extraction_result is not None
    assert result.extraction_result["schemaVersion"] == EXTRACTION_RESULT_SCHEMA_VERSION


def test_provider_metadata_is_required_in_success_results() -> None:
    understanding_fields = {field.name for field in fields(DocumentUnderstandingProviderResult)}
    extraction_fields = {field.name for field in fields(StructuredExtractionProviderResult)}

    assert "provider_metadata" in understanding_fields
    assert "provider_metadata" in extraction_fields

    evidence = build_evidence_input()
    metadata = build_provider_metadata()
    understanding_result = FakeDocumentUnderstandingProvider().analyze_document(
        DocumentUnderstandingRequest(evidence=evidence, provider_metadata=metadata)
    )
    extraction_result = FakeStructuredExtractionProvider().extract_structured_data(
        StructuredExtractionRequest(evidence=evidence, provider_metadata=metadata)
    )

    assert understanding_result.provider_metadata == metadata
    assert extraction_result.provider_metadata == metadata


def test_provider_metadata_is_required_in_failure_results() -> None:
    evidence = build_evidence_input()
    metadata = build_provider_metadata()
    error = ProviderError(
        code=ProviderErrorCode.PROVIDER_TIMEOUT,
        message="Provider timed out before returning a normalized result.",
        retryable=True,
        source_document_id=evidence.source_document_id,
        source_document_object_id=evidence.source_document_object_id,
    )

    result = StructuredExtractionProviderResult(
        status=ProviderResultStatus.ERROR,
        provider_metadata=metadata,
        source_document_id=evidence.source_document_id,
        source_document_object_id=evidence.source_document_object_id,
        error=error,
    )

    assert result.provider_metadata == metadata
    assert result.error == error


def test_error_envelope_preserves_source_document_ids() -> None:
    source_document_id = uuid4()
    source_document_object_id = uuid4()
    error = ProviderError(
        code=ProviderErrorCode.PROVIDER_UNAVAILABLE,
        message="Provider unavailable.",
        retryable=True,
        source_document_id=source_document_id,
        source_document_object_id=source_document_object_id,
    )

    result = DocumentUnderstandingProviderResult(
        status=ProviderResultStatus.ERROR,
        provider_metadata=build_provider_metadata(),
        source_document_id=source_document_id,
        source_document_object_id=source_document_object_id,
        error=error,
    )

    assert result.source_document_id == source_document_id
    assert result.source_document_object_id == source_document_object_id
    assert result.error is not None
    assert result.error.source_document_id == source_document_id
    assert result.error.source_document_object_id == source_document_object_id


def test_structured_extraction_result_uses_extraction_result_v1_schema() -> None:
    result = FakeStructuredExtractionProvider().extract_structured_data(
        StructuredExtractionRequest(
            evidence=build_evidence_input(),
            provider_metadata=build_provider_metadata(),
        )
    )

    assert result.schema_version == EXTRACTION_RESULT_SCHEMA_VERSION
    assert result.extraction_result is not None
    assert result.extraction_result["schemaVersion"] == "extraction_result.v1"


def test_result_contracts_do_not_expose_storage_internals_or_signed_urls() -> None:
    evidence = build_evidence_input()
    metadata = build_provider_metadata()
    understanding_result = FakeDocumentUnderstandingProvider().analyze_document(
        DocumentUnderstandingRequest(evidence=evidence, provider_metadata=metadata)
    )
    extraction_result = FakeStructuredExtractionProvider().extract_structured_data(
        StructuredExtractionRequest(evidence=evidence, provider_metadata=metadata)
    )

    result_keys = walk_keys(asdict(understanding_result)) | walk_keys(asdict(extraction_result))

    assert not (
        result_keys
        & {
            "storage_key",
            "storage_bucket",
            "storage_provider",
            "etag",
            "raw_provider_payload",
            "provider_raw_payload",
            "signed_url",
            "signedUrl",
            "previewUrl",
            "publicUrl",
        }
    )


def test_document_understanding_provider_does_not_return_extraction_result() -> None:
    result = FakeDocumentUnderstandingProvider().analyze_document(
        DocumentUnderstandingRequest(
            evidence=build_evidence_input(),
            provider_metadata=build_provider_metadata(),
        )
    )
    result_fields = {field.name for field in fields(result)}

    assert "extraction_result" not in result_fields
    assert result.output is not None


def test_structured_extraction_provider_accepts_optional_understanding() -> None:
    understanding = DocumentUnderstandingOutput(
        pages=[DocumentUnderstandingPage(page_number=1, text="Factura A")],
        text="Factura A",
    )

    result = FakeStructuredExtractionProvider().extract_structured_data(
        StructuredExtractionRequest(
            evidence=build_evidence_input(),
            provider_metadata=build_provider_metadata(),
            understanding=understanding,
        )
    )

    assert result.status == ProviderResultStatus.SUCCESS


def test_worker_extraction_module_imports_without_external_provider_dependencies() -> None:
    import controlpyme_worker.extraction as extraction

    assert extraction.DocumentUnderstandingProvider is DocumentUnderstandingProvider
    assert extraction.StructuredExtractionProvider is StructuredExtractionProvider
