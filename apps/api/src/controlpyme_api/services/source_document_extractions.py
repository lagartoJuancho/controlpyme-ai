from typing import Any, TypedDict
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from controlpyme_api.database.base import utc_now
from controlpyme_api.models.enums import ExtractionStatus
from controlpyme_api.models.source_document_extraction import SourceDocumentExtraction
from controlpyme_api.models.source_document_object import SourceDocumentObject
from controlpyme_api.schemas.source_documents import (
    SourceDocumentExtractionRead,
    SourceDocumentExtractionSummaryRead,
)
from controlpyme_api.services.active_context import ActiveContext

REQUIRED_PROVIDER_METADATA_FIELDS = frozenset(
    {
        "provider",
        "providerType",
        "model",
        "providerVersion",
        "schemaVersion",
    }
)
OPTIONAL_PROVIDER_METADATA_FIELDS = frozenset(
    {
        "promptVersion",
        "startedAt",
        "completedAt",
    }
)
ALLOWED_PROVIDER_METADATA_FIELDS = (
    REQUIRED_PROVIDER_METADATA_FIELDS | OPTIONAL_PROVIDER_METADATA_FIELDS
)
FORBIDDEN_PROVIDER_METADATA_FIELDS = frozenset(
    {
        "bucket",
        "storageKey",
        "signedUrl",
        "rawPayload",
        "bytes",
    }
)


class BaseExtractionReference(TypedDict):
    sourceDocumentExtractionId: str
    extractionVersion: int
    schemaVersion: str


class InvalidProviderMetadataError(ValueError):
    pass


class InvalidExtractionPayloadError(ValueError):
    pass


class SourceDocumentObjectScopeError(ValueError):
    pass


class ExtractionVersionConflictError(RuntimeError):
    pass


def validate_provider_metadata(provider_metadata: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(provider_metadata, dict):
        raise InvalidProviderMetadataError("provider_metadata_must_be_object")

    metadata_keys = set(provider_metadata.keys())
    forbidden_keys = metadata_keys & FORBIDDEN_PROVIDER_METADATA_FIELDS
    if forbidden_keys:
        raise InvalidProviderMetadataError("provider_metadata_contains_forbidden_fields")

    missing_required_fields = REQUIRED_PROVIDER_METADATA_FIELDS - metadata_keys
    if missing_required_fields:
        raise InvalidProviderMetadataError("provider_metadata_missing_required_fields")

    unexpected_fields = metadata_keys - ALLOWED_PROVIDER_METADATA_FIELDS
    if unexpected_fields:
        raise InvalidProviderMetadataError("provider_metadata_contains_unexpected_fields")

    validated_metadata: dict[str, Any] = {}
    for field_name in ALLOWED_PROVIDER_METADATA_FIELDS:
        if field_name not in provider_metadata:
            continue
        value = provider_metadata[field_name]
        if value is None:
            if field_name in REQUIRED_PROVIDER_METADATA_FIELDS:
                raise InvalidProviderMetadataError("provider_metadata_required_field_null")
            continue
        if not isinstance(value, str) or not value.strip():
            raise InvalidProviderMetadataError("provider_metadata_field_must_be_non_empty_string")
        validated_metadata[field_name] = value.strip()

    return validated_metadata


def build_base_extraction_reference(
    extraction: SourceDocumentExtraction,
) -> BaseExtractionReference:
    return BaseExtractionReference(
        sourceDocumentExtractionId=str(extraction.id),
        extractionVersion=extraction.extraction_version,
        schemaVersion=extraction.schema_version,
    )


def derive_extraction_summary_fields(
    extraction_result: dict[str, Any] | None,
) -> tuple[str | None, str | None, float | None, int]:
    if extraction_result is None:
        return None, None, None, 0

    document_type = extraction_result.get("documentType")
    invoice_fiscal_type = extraction_result.get("invoiceFiscalType")
    overall_confidence = extraction_result.get("overallConfidence")
    fields = extraction_result.get("fields")

    normalized_document_type = document_type if isinstance(document_type, str) else None
    normalized_invoice_fiscal_type = (
        invoice_fiscal_type if isinstance(invoice_fiscal_type, str) else None
    )
    normalized_overall_confidence = (
        float(overall_confidence) if isinstance(overall_confidence, int | float) else None
    )
    field_count = len(fields) if isinstance(fields, list) else 0
    return (
        normalized_document_type,
        normalized_invoice_fiscal_type,
        normalized_overall_confidence,
        field_count,
    )


def validate_extraction_payload(
    extraction_status: ExtractionStatus,
    extraction_result: dict[str, Any] | None,
    error_code: str | None,
    error_message: str | None,
) -> None:
    if extraction_status == ExtractionStatus.FAILED:
        if extraction_result is not None:
            raise InvalidExtractionPayloadError("failed_extraction_must_not_include_result")
        if not error_code or not error_code.strip():
            raise InvalidExtractionPayloadError("failed_extraction_requires_error_code")
        if not error_message or not error_message.strip():
            raise InvalidExtractionPayloadError("failed_extraction_requires_error_message")
        return

    if extraction_result is None:
        raise InvalidExtractionPayloadError("successful_extraction_requires_result")
    if error_code is not None or error_message is not None:
        raise InvalidExtractionPayloadError("successful_extraction_must_not_include_error_fields")


def allocate_next_extraction_version(
    session: Session,
    source_document_id: UUID,
) -> int:
    # TASK-034 will add SELECT ... FOR UPDATE around version allocation.
    max_version = session.scalar(
        select(func.max(SourceDocumentExtraction.extraction_version)).where(
            SourceDocumentExtraction.source_document_id == source_document_id
        )
    )
    return (max_version or 0) + 1


def get_source_document_object_for_extraction(
    session: Session,
    company_id: UUID,
    source_document_id: UUID,
    source_document_object_id: UUID,
) -> SourceDocumentObject:
    source_document_object = session.get(SourceDocumentObject, source_document_object_id)
    if source_document_object is None:
        raise SourceDocumentObjectScopeError("source_document_object_not_found")
    if source_document_object.company_id != company_id:
        raise SourceDocumentObjectScopeError("source_document_object_company_mismatch")
    if source_document_object.source_document_id != source_document_id:
        raise SourceDocumentObjectScopeError("source_document_object_document_mismatch")
    return source_document_object


def get_latest_source_document_extraction(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocumentExtraction | None:
    statement = (
        select(SourceDocumentExtraction)
        .where(
            SourceDocumentExtraction.company_id == active_context.company.id,
            SourceDocumentExtraction.source_document_id == source_document_id,
        )
        .order_by(
            SourceDocumentExtraction.extraction_version.desc(),
            SourceDocumentExtraction.id.desc(),
        )
        .limit(1)
    )
    return session.execute(statement).scalar_one_or_none()


def build_source_document_extraction_read(
    extraction: SourceDocumentExtraction,
) -> SourceDocumentExtractionRead:
    return SourceDocumentExtractionRead(
        status=extraction.extraction_status.value,
        result=extraction.extraction_result,
        summary=SourceDocumentExtractionSummaryRead(
            document_type=extraction.document_type,
            invoice_fiscal_type=extraction.invoice_fiscal_type,
            overall_confidence=extraction.overall_confidence,
            field_count=extraction.field_count,
        ),
    )


def derive_detail_extraction_artifacts(
    extraction: SourceDocumentExtraction | None,
) -> tuple[SourceDocumentExtractionRead, list[object], list[object], list[str]]:
    if extraction is None:
        return (
            SourceDocumentExtractionRead(
                status="not_available",
                result=None,
                summary=SourceDocumentExtractionSummaryRead(
                    document_type=None,
                    invoice_fiscal_type=None,
                    overall_confidence=None,
                    field_count=0,
                ),
            ),
            [],
            [],
            [],
        )

    extraction_read = build_source_document_extraction_read(extraction)
    if extraction.extraction_result is None:
        return extraction_read, [], [], []

    warnings = extraction.extraction_result.get("warnings")
    conflicts = extraction.extraction_result.get("conflicts")
    missing_fields = extraction.extraction_result.get("missingFields")
    return (
        extraction_read,
        warnings if isinstance(warnings, list) else [],
        conflicts if isinstance(conflicts, list) else [],
        missing_fields if isinstance(missing_fields, list) else [],
    )


def create_source_document_extraction(
    session: Session,
    company_id: UUID,
    source_document_id: UUID,
    source_document_object_id: UUID,
    extraction_status: ExtractionStatus,
    schema_version: str,
    provider_metadata: dict[str, Any],
    extraction_result: dict[str, Any] | None = None,
    error_code: str | None = None,
    error_message: str | None = None,
    *,
    extraction_version: int | None = None,
) -> SourceDocumentExtraction:
    validated_provider_metadata = validate_provider_metadata(provider_metadata)
    validate_extraction_payload(
        extraction_status=extraction_status,
        extraction_result=extraction_result,
        error_code=error_code,
        error_message=error_message,
    )
    get_source_document_object_for_extraction(
        session=session,
        company_id=company_id,
        source_document_id=source_document_id,
        source_document_object_id=source_document_object_id,
    )

    next_version = (
        extraction_version
        if extraction_version is not None
        else allocate_next_extraction_version(session, source_document_id)
    )
    document_type, invoice_fiscal_type, overall_confidence, field_count = (
        derive_extraction_summary_fields(extraction_result)
    )
    completed_at = utc_now() if extraction_status != ExtractionStatus.FAILED else None
    failed_at = utc_now() if extraction_status == ExtractionStatus.FAILED else None

    extraction = SourceDocumentExtraction(
        company_id=company_id,
        source_document_id=source_document_id,
        source_document_object_id=source_document_object_id,
        extraction_version=next_version,
        schema_version=schema_version,
        extraction_status=extraction_status,
        extraction_result=extraction_result,
        provider_metadata=validated_provider_metadata,
        document_type=document_type,
        invoice_fiscal_type=invoice_fiscal_type,
        overall_confidence=overall_confidence,
        field_count=field_count,
        completed_at=completed_at,
        failed_at=failed_at,
        error_code=error_code.strip() if error_code is not None else None,
        error_message=error_message.strip() if error_message is not None else None,
    )
    session.add(extraction)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ExtractionVersionConflictError("source_document_extraction_version_conflict") from exc
    session.refresh(extraction)
    return extraction
