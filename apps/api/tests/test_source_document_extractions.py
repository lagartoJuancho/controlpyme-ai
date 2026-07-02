from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest
from sqlalchemy.exc import IntegrityError

from controlpyme_api.models.company import Company
from controlpyme_api.models.company_membership import CompanyMembership
from controlpyme_api.models.enums import (
    CompanyStatus,
    EvidenceTypeHint,
    ExtractionStatus,
    MembershipRole,
    MembershipStatus,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.models.source_document_extraction import SourceDocumentExtraction
from controlpyme_api.models.source_document_object import SourceDocumentObject
from controlpyme_api.models.user import User
from controlpyme_api.services.active_context import ActiveContext
from controlpyme_api.services.source_document_extractions import (
    ExtractionVersionConflictError,
    InvalidExtractionPayloadError,
    InvalidProviderMetadataError,
    SourceDocumentObjectScopeError,
    allocate_next_extraction_version,
    build_base_extraction_reference,
    build_source_document_extraction_read,
    create_source_document_extraction,
    derive_detail_extraction_artifacts,
    get_latest_source_document_extraction,
    validate_provider_metadata,
)
from controlpyme_api.services.source_documents import build_source_document_detail_read


def build_valid_provider_metadata() -> dict[str, str]:
    return {
        "provider": "example_provider",
        "providerType": "structured_extraction",
        "model": "example-model",
        "providerVersion": "1.0.0",
        "schemaVersion": "extraction_result.v1",
        "promptVersion": "manual-upload-extraction-v1",
        "startedAt": "2026-06-23T08:00:00.000Z",
        "completedAt": "2026-06-23T08:00:05.000Z",
    }


def build_extraction_result(
    *,
    source_document_id: UUID,
    source_document_object_id: UUID,
    document_type: str = "received_invoice",
    invoice_fiscal_type: str = "factura_a",
    overall_confidence: float = 0.96,
    warnings: list[object] | None = None,
    conflicts: list[object] | None = None,
    missing_fields: list[str] | None = None,
) -> dict[str, object]:
    return {
        "schemaVersion": "extraction_result.v1",
        "sourceDocumentId": str(source_document_id),
        "sourceEvidence": {
            "sourceDocumentId": str(source_document_id),
            "objectId": str(source_document_object_id),
            "objectRole": "original",
        },
        "documentType": document_type,
        "invoiceFiscalType": invoice_fiscal_type,
        "overallConfidence": overall_confidence,
        "fields": [
            {
                "key": "invoice_number",
                "value": "0003-00001234",
                "confidence": 0.98,
                "status": "extracted",
            }
        ],
        "warnings": warnings or [],
        "conflicts": conflicts or [],
        "missingFields": missing_fields or [],
        "provider": {
            "providerName": "example_provider",
            "modelName": "example-model",
        },
        "rawOutputReference": None,
        "extractedAt": "2026-06-23T08:00:05.000Z",
    }


def build_source_document(company_id: UUID, uploaded_by_user_id: UUID) -> SourceDocument:
    source_document = SourceDocument(
        company_id=company_id,
        uploaded_by_user_id=uploaded_by_user_id,
        source_channel=SourceChannel.MANUAL_UPLOAD,
        original_filename="invoice.pdf",
        content_type="application/pdf",
        file_size_bytes=12345,
        evidence_type_hint=EvidenceTypeHint.INVOICE,
        processing_status=ProcessingStatus.STORED,
        storage_status=StorageStatus.STORED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.id = uuid4()
    return source_document


def build_source_document_object(
    source_document: SourceDocument,
    *,
    company_id: UUID | None = None,
) -> SourceDocumentObject:
    source_document_object = SourceDocumentObject(
        source_document_id=source_document.id,
        company_id=company_id or source_document.company_id,
        storage_provider="memory",
        storage_bucket="evidence",
        storage_key="company/source/original",
        content_type="application/pdf",
        content_length_bytes=12345,
        checksum="sha256:example",
        etag="etag-example",
        object_role="original",
        stored_at=datetime(2026, 6, 23, 6, 11, tzinfo=UTC),
    )
    source_document_object.id = uuid4()
    return source_document_object


def build_active_context(company_id: UUID | None = None) -> ActiveContext:
    user = User(
        clerk_user_id="local_dev_user",
        email="local@example.local",
        display_name="Local Dev User",
    )
    user.id = uuid4()
    company = Company(name="ControlPyme Local Company", status=CompanyStatus.ACTIVE)
    company.id = company_id or uuid4()
    membership = CompanyMembership(
        user_id=user.id,
        company_id=company.id,
        role=MembershipRole.OWNER,
        status=MembershipStatus.ACTIVE,
    )
    membership.id = uuid4()
    return ActiveContext(user=user, company=company, membership=membership)


class ExtractionFakeSession:
    def __init__(self) -> None:
        self.source_document_objects: list[SourceDocumentObject] = []
        self.source_document_extractions: list[SourceDocumentExtraction] = []
        self.added: list[object] = []
        self.committed = False
        self.rollback_called = False
        self.raise_integrity_error_on_commit = False

    def add(self, instance: object) -> None:
        self.added.append(instance)
        if isinstance(instance, SourceDocumentExtraction):
            self.source_document_extractions.append(instance)

    def commit(self) -> None:
        if self.raise_integrity_error_on_commit:
            self.rollback_called = False
            raise IntegrityError(
                "duplicate source document extraction version",
                params=None,
                orig=Exception("unique_violation"),
            )
        self.committed = True

    def rollback(self) -> None:
        self.rollback_called = True
        if self.raise_integrity_error_on_commit:
            self.source_document_extractions = [
                extraction
                for extraction in self.source_document_extractions
                if extraction.id is not None
            ]

    def refresh(self, instance: object) -> None:
        if isinstance(instance, SourceDocumentExtraction) and instance.id is None:
            instance.id = uuid4()

    def get(self, model, instance_id: UUID):
        if model is SourceDocumentObject:
            return next(
                (
                    source_document_object
                    for source_document_object in self.source_document_objects
                    if source_document_object.id == instance_id
                ),
                None,
            )
        return None

    def scalar(self, statement):
        versions = [
            extraction.extraction_version
            for extraction in self.source_document_extractions
            if extraction.source_document_id in statement.compile().params.values()
        ]
        return max(versions) if versions else None

    def execute(self, statement):
        entity = statement.column_descriptions[0].get("entity")
        if entity is SourceDocumentExtraction:
            params = statement.compile().params
            matching_extractions = [
                extraction
                for extraction in self.source_document_extractions
                if extraction.company_id in params.values()
                and extraction.source_document_id in params.values()
            ]
            latest_extraction = max(
                matching_extractions,
                key=lambda extraction: (extraction.extraction_version, str(extraction.id)),
                default=None,
            )
            return ExtractionExecuteResult(latest_extraction)
        raise AssertionError(f"Unexpected execute entity: {entity}")


class ExtractionExecuteResult:
    def __init__(self, item: SourceDocumentExtraction | None) -> None:
        self.item = item

    def scalar_one_or_none(self) -> SourceDocumentExtraction | None:
        return self.item


def test_validate_provider_metadata_accepts_valid_contract() -> None:
    validated = validate_provider_metadata(build_valid_provider_metadata())

    assert validated["provider"] == "example_provider"
    assert validated["providerType"] == "structured_extraction"
    assert validated["schemaVersion"] == "extraction_result.v1"


@pytest.mark.parametrize(
    "provider_metadata,expected_error",
    [
        ({}, "provider_metadata_missing_required_fields"),
        (
            {
                **build_valid_provider_metadata(),
                "bucket": "evidence",
            },
            "provider_metadata_contains_forbidden_fields",
        ),
        (
            {
                **build_valid_provider_metadata(),
                "unexpected": "value",
            },
            "provider_metadata_contains_unexpected_fields",
        ),
        (
            {
                **build_valid_provider_metadata(),
                "provider": "   ",
            },
            "provider_metadata_field_must_be_non_empty_string",
        ),
    ],
)
def test_validate_provider_metadata_rejects_invalid_contract(
    provider_metadata: dict[str, str],
    expected_error: str,
) -> None:
    with pytest.raises(InvalidProviderMetadataError, match=expected_error):
        validate_provider_metadata(provider_metadata)


def test_build_base_extraction_reference_shape() -> None:
    extraction = SourceDocumentExtraction(
        company_id=uuid4(),
        source_document_id=uuid4(),
        source_document_object_id=uuid4(),
        extraction_version=2,
        schema_version="extraction_result.v1",
        extraction_status=ExtractionStatus.SUCCEEDED,
        extraction_result={"fields": []},
        provider_metadata=build_valid_provider_metadata(),
        field_count=0,
        completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
    )
    extraction.id = uuid4()

    reference = build_base_extraction_reference(extraction)

    assert reference == {
        "sourceDocumentExtractionId": str(extraction.id),
        "extractionVersion": 2,
        "schemaVersion": "extraction_result.v1",
    }


def test_create_source_document_extraction_persists_success() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]
    extraction_result = build_extraction_result(
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
    )

    extraction = create_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_status=ExtractionStatus.SUCCEEDED,
        schema_version="extraction_result.v1",
        provider_metadata=build_valid_provider_metadata(),
        extraction_result=extraction_result,
    )

    assert fake_session.committed is True
    assert extraction.extraction_version == 1
    assert extraction.extraction_status == ExtractionStatus.SUCCEEDED
    assert extraction.document_type == "received_invoice"
    assert extraction.invoice_fiscal_type == "factura_a"
    assert extraction.overall_confidence == 0.96
    assert extraction.field_count == 1
    assert extraction.extraction_result == extraction_result
    assert extraction.failed_at is None
    assert extraction.completed_at is not None


def test_create_source_document_extraction_persists_partial() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]
    extraction_result = build_extraction_result(
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        warnings=[{"code": "low_confidence", "message": "Check total", "severity": "warning"}],
        missing_fields=["due_date"],
    )

    extraction = create_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_status=ExtractionStatus.PARTIAL,
        schema_version="extraction_result.v1",
        provider_metadata=build_valid_provider_metadata(),
        extraction_result=extraction_result,
    )

    assert extraction.extraction_status == ExtractionStatus.PARTIAL
    assert extraction.extraction_result is not None
    assert extraction.field_count == 1


def test_create_source_document_extraction_persists_failed() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]

    extraction = create_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_status=ExtractionStatus.FAILED,
        schema_version="extraction_result.v1",
        provider_metadata=build_valid_provider_metadata(),
        error_code="provider_timeout",
        error_message="Provider timed out",
    )

    assert extraction.extraction_status == ExtractionStatus.FAILED
    assert extraction.extraction_result is None
    assert extraction.failed_at is not None
    assert extraction.completed_at is None
    assert extraction.error_code == "provider_timeout"


def test_create_source_document_extraction_versions_increment() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]
    extraction_result = build_extraction_result(
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
    )

    first_extraction = create_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_status=ExtractionStatus.SUCCEEDED,
        schema_version="extraction_result.v1",
        provider_metadata=build_valid_provider_metadata(),
        extraction_result=extraction_result,
    )
    second_extraction = create_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_status=ExtractionStatus.SUCCEEDED,
        schema_version="extraction_result.v1",
        provider_metadata=build_valid_provider_metadata(),
        extraction_result=extraction_result,
    )

    assert first_extraction.extraction_version == 1
    assert second_extraction.extraction_version == 2


def test_allocate_next_extraction_version_uses_max_plus_one() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_extractions = [
        SourceDocumentExtraction(
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_version=3,
            schema_version="extraction_result.v1",
            extraction_status=ExtractionStatus.SUCCEEDED,
            extraction_result={"fields": []},
            provider_metadata=build_valid_provider_metadata(),
            field_count=0,
            completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
        )
    ]

    assert (
        allocate_next_extraction_version(fake_session, source_document.id)  # type: ignore[arg-type]
        == 4
    )


def test_create_source_document_extraction_raises_on_duplicate_version() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]
    fake_session.raise_integrity_error_on_commit = True
    extraction_result = build_extraction_result(
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
    )

    with pytest.raises(ExtractionVersionConflictError):
        create_source_document_extraction(
            session=fake_session,  # type: ignore[arg-type]
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_status=ExtractionStatus.SUCCEEDED,
            schema_version="extraction_result.v1",
            provider_metadata=build_valid_provider_metadata(),
            extraction_result=extraction_result,
            extraction_version=1,
        )


def test_create_source_document_extraction_rejects_cross_company_object() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    other_company_object = build_source_document_object(
        source_document,
        company_id=uuid4(),
    )
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [other_company_object]

    with pytest.raises(SourceDocumentObjectScopeError, match="company_mismatch"):
        create_source_document_extraction(
            session=fake_session,  # type: ignore[arg-type]
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=other_company_object.id,
            extraction_status=ExtractionStatus.SUCCEEDED,
            schema_version="extraction_result.v1",
            provider_metadata=build_valid_provider_metadata(),
            extraction_result=build_extraction_result(
                source_document_id=source_document.id,
                source_document_object_id=other_company_object.id,
            ),
        )


def test_create_source_document_extraction_rejects_object_from_other_document() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    other_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    other_document_object = build_source_document_object(other_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [other_document_object]

    with pytest.raises(SourceDocumentObjectScopeError, match="document_mismatch"):
        create_source_document_extraction(
            session=fake_session,  # type: ignore[arg-type]
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=other_document_object.id,
            extraction_status=ExtractionStatus.SUCCEEDED,
            schema_version="extraction_result.v1",
            provider_metadata=build_valid_provider_metadata(),
            extraction_result=build_extraction_result(
                source_document_id=source_document.id,
                source_document_object_id=other_document_object.id,
            ),
        )


def test_get_latest_source_document_extraction_returns_highest_version() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_extractions = [
        SourceDocumentExtraction(
            id=uuid4(),
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_version=1,
            schema_version="extraction_result.v1",
            extraction_status=ExtractionStatus.SUCCEEDED,
            extraction_result={"fields": []},
            provider_metadata=build_valid_provider_metadata(),
            field_count=0,
            completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
        ),
        SourceDocumentExtraction(
            id=uuid4(),
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_version=2,
            schema_version="extraction_result.v1",
            extraction_status=ExtractionStatus.PARTIAL,
            extraction_result={"fields": [{"key": "total_amount"}]},
            provider_metadata=build_valid_provider_metadata(),
            field_count=1,
            completed_at=datetime(2026, 6, 23, 8, 1, 5, tzinfo=UTC),
        ),
    ]

    latest_extraction = get_latest_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        active_context=active_context,
        source_document_id=source_document.id,
    )

    assert latest_extraction is not None
    assert latest_extraction.extraction_version == 2
    assert latest_extraction.extraction_status == ExtractionStatus.PARTIAL


def test_get_latest_source_document_extraction_enforces_company_isolation() -> None:
    active_context = build_active_context()
    other_company_id = uuid4()
    source_document = build_source_document(
        company_id=other_company_id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_extractions = [
        SourceDocumentExtraction(
            id=uuid4(),
            company_id=other_company_id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_version=1,
            schema_version="extraction_result.v1",
            extraction_status=ExtractionStatus.SUCCEEDED,
            extraction_result={"fields": []},
            provider_metadata=build_valid_provider_metadata(),
            field_count=0,
            completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
        )
    ]

    latest_extraction = get_latest_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        active_context=active_context,
        source_document_id=source_document.id,
    )

    assert latest_extraction is None


def test_derive_detail_extraction_artifacts_returns_placeholders_without_extraction() -> None:
    extraction_read, warnings, conflicts, missing_fields = derive_detail_extraction_artifacts(None)

    assert extraction_read.status == "not_available"
    assert extraction_read.result is None
    assert extraction_read.summary.field_count == 0
    assert warnings == []
    assert conflicts == []
    assert missing_fields == []


def test_build_source_document_detail_read_includes_latest_extraction() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    extraction_result = build_extraction_result(
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        warnings=[{"code": "low_confidence", "message": "Check total", "severity": "warning"}],
        conflicts=[{"fieldKey": "total_amount", "message": "Mismatch", "candidates": []}],
        missing_fields=["due_date"],
    )
    latest_extraction = SourceDocumentExtraction(
        id=uuid4(),
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_version=1,
        schema_version="extraction_result.v1",
        extraction_status=ExtractionStatus.SUCCEEDED,
        extraction_result=extraction_result,
        provider_metadata=build_valid_provider_metadata(),
        document_type="received_invoice",
        invoice_fiscal_type="factura_a",
        overall_confidence=0.96,
        field_count=1,
        completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
    )

    detail = build_source_document_detail_read(
        source_document,
        latest_extraction=latest_extraction,
    )

    assert detail.extraction.status == "succeeded"
    assert detail.extraction.result == extraction_result
    assert detail.extraction.summary.document_type == "received_invoice"
    assert detail.extraction.summary.field_count == 1
    assert detail.review.status == "not_evaluated"
    assert detail.warnings == extraction_result["warnings"]
    assert detail.conflicts == extraction_result["conflicts"]
    assert detail.missing_fields == extraction_result["missingFields"]


def test_build_source_document_detail_read_failed_extraction_keeps_review_placeholder() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    failed_extraction = SourceDocumentExtraction(
        id=uuid4(),
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_version=1,
        schema_version="extraction_result.v1",
        extraction_status=ExtractionStatus.FAILED,
        extraction_result=None,
        provider_metadata=build_valid_provider_metadata(),
        field_count=0,
        failed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
        error_code="provider_timeout",
        error_message="Provider timed out",
    )

    detail = build_source_document_detail_read(
        source_document,
        latest_extraction=failed_extraction,
    )

    assert detail.extraction.status == "failed"
    assert detail.extraction.result is None
    assert detail.review.status == "not_evaluated"
    assert detail.warnings == []


def test_create_source_document_extraction_does_not_mutate_source_document_status() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    original_processing_status = source_document.processing_status
    original_storage_status = source_document.storage_status
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]

    create_source_document_extraction(
        session=fake_session,  # type: ignore[arg-type]
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        source_document_object_id=source_document_object.id,
        extraction_status=ExtractionStatus.SUCCEEDED,
        schema_version="extraction_result.v1",
        provider_metadata=build_valid_provider_metadata(),
        extraction_result=build_extraction_result(
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
        ),
    )

    assert source_document.processing_status == original_processing_status
    assert source_document.storage_status == original_storage_status


def test_build_source_document_extraction_read_does_not_expose_storage_internals() -> None:
    extraction = SourceDocumentExtraction(
        id=uuid4(),
        company_id=uuid4(),
        source_document_id=uuid4(),
        source_document_object_id=uuid4(),
        extraction_version=1,
        schema_version="extraction_result.v1",
        extraction_status=ExtractionStatus.SUCCEEDED,
        extraction_result={"fields": []},
        provider_metadata=build_valid_provider_metadata(),
        field_count=0,
        completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
    )

    extraction_read = build_source_document_extraction_read(extraction)
    payload = extraction_read.model_dump(by_alias=True)

    assert "providerMetadata" not in payload
    assert "storageKey" not in payload
    assert "bucket" not in payload


def test_extraction_migration_revision_chain() -> None:
    import importlib.util
    from pathlib import Path

    migration_path = (
        Path(__file__).parents[1]
        / "migrations"
        / "versions"
        / "20260630_007_add_source_document_extractions.py"
    )
    spec = importlib.util.spec_from_file_location(
        "add_source_document_extractions",
        migration_path,
    )
    assert spec is not None
    assert spec.loader is not None
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)

    assert migration.revision == "20260630_007"
    assert migration.down_revision == "20260630_006"
    assert migration.extraction_status_enum.name == "extraction_status"


def test_create_source_document_extraction_rejects_failed_payload_with_result() -> None:
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
    )
    source_document_object = build_source_document_object(source_document)
    fake_session = ExtractionFakeSession()
    fake_session.source_document_objects = [source_document_object]

    with pytest.raises(InvalidExtractionPayloadError):
        create_source_document_extraction(
            session=fake_session,  # type: ignore[arg-type]
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_status=ExtractionStatus.FAILED,
            schema_version="extraction_result.v1",
            provider_metadata=build_valid_provider_metadata(),
            extraction_result={"fields": []},
            error_code="provider_timeout",
            error_message="Provider timed out",
        )
