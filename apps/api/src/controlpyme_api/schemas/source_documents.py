from datetime import datetime
from pathlib import PurePath
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from controlpyme_api.models.enums import (
    EvidenceTypeHint,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)

MANUAL_UPLOAD_VALIDATION_ERROR_CODE = "manual_upload_validation_failed"
MAX_MANUAL_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024
ALLOWED_MANUAL_UPLOAD_CONTENT_TYPES = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
        "text/csv",
    }
)
ALLOWED_MANUAL_UPLOAD_FILE_EXTENSIONS = frozenset(
    {
        ".pdf",
        ".jpg",
        ".jpeg",
        ".png",
        ".webp",
        ".csv",
    }
)
SOURCE_DOCUMENT_SOFT_DELETED_AUDIT_EVENT_NAME = "source_document_soft_deleted"
SOURCE_DOCUMENT_REVIEW_DECISION_CONFIRMED_AUDIT_EVENT_NAME = "review_decision_confirmed"
SOURCE_DOCUMENT_REVIEW_CORRECTION_APPLIED_AUDIT_EVENT_NAME = "review_correction_applied"
SOURCE_DOCUMENT_REVIEW_DECISION_REJECTED_AUDIT_EVENT_NAME = "review_decision_rejected"
SOURCE_DOCUMENT_REVIEW_CORRECTION_SCHEMA_VERSION = "source_document_review_correction.v1"
REVIEW_REJECTION_REASONS = frozenset(
    {
        "unsupported_document",
        "unreadable_document",
        "duplicate_document",
        "wrong_company",
        "missing_required_information",
        "invalid_document",
        "other",
    }
)
MANUAL_UPLOAD_ALLOWED_METADATA_FIELDS = frozenset(
    {
        "original_filename",
        "content_type",
        "file_size_bytes",
        "evidence_type_hint",
    }
)


def to_camel(value: str) -> str:
    parts = value.split("_")
    return parts[0] + "".join(part.capitalize() for part in parts[1:])


type ManualUploadValidationIssue = dict[str, str]
type ReviewRejectionReason = Literal[
    "unsupported_document",
    "unreadable_document",
    "duplicate_document",
    "wrong_company",
    "missing_required_information",
    "invalid_document",
    "other",
]


class ManualUploadValidationError(Exception):
    def __init__(self, errors: list[ManualUploadValidationIssue]) -> None:
        self.errors = errors
        super().__init__(MANUAL_UPLOAD_VALIDATION_ERROR_CODE)


def build_manual_upload_validation_detail(
    errors: list[ManualUploadValidationIssue],
) -> dict[str, object]:
    return {
        "code": MANUAL_UPLOAD_VALIDATION_ERROR_CODE,
        "errors": errors,
    }


def validation_issue(field: str, code: str, message: str) -> ManualUploadValidationIssue:
    return {
        "field": field,
        "code": code,
        "message": message,
    }


def validate_manual_upload_source_document_payload(
    payload: Any,
) -> "ManualUploadSourceDocumentCreate":
    if not isinstance(payload, dict):
        raise ManualUploadValidationError(
            [
                validation_issue(
                    field="body",
                    code="missing_required_metadata",
                    message="Manual upload metadata is required.",
                )
            ]
        )

    errors: list[ManualUploadValidationIssue] = []
    validate_allowed_metadata_fields(payload, errors)
    original_filename = validate_original_filename(payload, errors)
    content_type = validate_content_type(payload, errors)
    file_size_bytes = validate_file_size_bytes(payload, errors)
    evidence_type_hint = validate_evidence_type_hint(payload, errors)

    if errors:
        raise ManualUploadValidationError(errors)

    return ManualUploadSourceDocumentCreate(
        original_filename=original_filename,
        content_type=content_type,
        file_size_bytes=file_size_bytes,
        evidence_type_hint=evidence_type_hint,
    )


def validate_allowed_metadata_fields(
    payload: dict[str, Any],
    errors: list[ManualUploadValidationIssue],
) -> None:
    unexpected_fields = sorted(set(payload) - MANUAL_UPLOAD_ALLOWED_METADATA_FIELDS)
    for field in unexpected_fields:
        errors.append(
            validation_issue(
                field=field,
                code="missing_required_metadata",
                message="Unsupported manual upload metadata field.",
            )
        )


def validate_original_filename(
    payload: dict[str, Any],
    errors: list[ManualUploadValidationIssue],
) -> str:
    value = payload.get("original_filename")
    if value is None:
        errors.append(
            validation_issue(
                field="original_filename",
                code="missing_required_metadata",
                message="Original filename is required.",
            )
        )
        return ""

    if not isinstance(value, str) or not value.strip():
        errors.append(
            validation_issue(
                field="original_filename",
                code="blank_original_filename",
                message="Original filename must not be blank.",
            )
        )
        return ""

    stripped_value = value.strip()
    if len(stripped_value) > 512:
        errors.append(
            validation_issue(
                field="original_filename",
                code="missing_required_metadata",
                message="Original filename must be at most 512 characters.",
            )
        )
        return stripped_value

    extension = PurePath(stripped_value).suffix.lower()
    if extension not in ALLOWED_MANUAL_UPLOAD_FILE_EXTENSIONS:
        errors.append(
            validation_issue(
                field="original_filename",
                code="unsupported_file_extension",
                message="Unsupported file extension.",
            )
        )

    return stripped_value


def validate_content_type(
    payload: dict[str, Any],
    errors: list[ManualUploadValidationIssue],
) -> str:
    value = payload.get("content_type")
    if value is None:
        errors.append(
            validation_issue(
                field="content_type",
                code="missing_required_metadata",
                message="Content type is required.",
            )
        )
        return ""

    if not isinstance(value, str) or not value.strip():
        errors.append(
            validation_issue(
                field="content_type",
                code="blank_content_type",
                message="Content type must not be blank.",
            )
        )
        return ""

    normalized_value = value.strip().lower()
    if normalized_value not in ALLOWED_MANUAL_UPLOAD_CONTENT_TYPES:
        errors.append(
            validation_issue(
                field="content_type",
                code="unsupported_content_type",
                message="Unsupported content type.",
            )
        )

    return normalized_value


def validate_file_size_bytes(
    payload: dict[str, Any],
    errors: list[ManualUploadValidationIssue],
) -> int:
    value = payload.get("file_size_bytes")
    if value is None:
        errors.append(
            validation_issue(
                field="file_size_bytes",
                code="missing_required_metadata",
                message="File size is required.",
            )
        )
        return 0

    if not isinstance(value, int) or isinstance(value, bool) or value <= 0:
        errors.append(
            validation_issue(
                field="file_size_bytes",
                code="file_size_must_be_positive",
                message="File size must be greater than 0 bytes.",
            )
        )
        return 0

    if value > MAX_MANUAL_UPLOAD_FILE_SIZE_BYTES:
        errors.append(
            validation_issue(
                field="file_size_bytes",
                code="file_size_exceeds_limit",
                message="File size exceeds the 25 MB limit.",
            )
        )

    return value


def validate_evidence_type_hint(
    payload: dict[str, Any],
    errors: list[ManualUploadValidationIssue],
) -> EvidenceTypeHint:
    value = payload.get("evidence_type_hint")
    if value is None:
        errors.append(
            validation_issue(
                field="evidence_type_hint",
                code="missing_required_metadata",
                message="Evidence type hint is required.",
            )
        )
        return EvidenceTypeHint.UNKNOWN

    try:
        return EvidenceTypeHint(value)
    except ValueError:
        errors.append(
            validation_issue(
                field="evidence_type_hint",
                code="invalid_evidence_type_hint",
                message="Invalid evidence type hint.",
            )
        )
        return EvidenceTypeHint.UNKNOWN


class ManualUploadSourceDocumentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    original_filename: str = Field(min_length=1, max_length=512)
    content_type: str = Field(min_length=1, max_length=255)
    file_size_bytes: int = Field(ge=0)
    evidence_type_hint: EvidenceTypeHint

    @field_validator("original_filename", "content_type")
    @classmethod
    def reject_blank_strings(cls, value: str) -> str:
        stripped_value = value.strip()
        if not stripped_value:
            raise ValueError("must not be blank")
        return stripped_value


class SourceDocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    company_id: UUID
    uploaded_by_user_id: UUID
    source_channel: SourceChannel
    original_filename: str
    content_type: str
    file_size_bytes: int
    evidence_type_hint: EvidenceTypeHint
    processing_status: ProcessingStatus
    storage_status: StorageStatus
    received_at: datetime


class SourceDocumentHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source_channel: SourceChannel
    original_filename: str
    content_type: str
    file_size_bytes: int
    evidence_type_hint: EvidenceTypeHint
    processing_status: ProcessingStatus
    storage_status: StorageStatus
    received_at: datetime
    uploaded_by_user_id: UUID


class SourceDocumentHistoryRead(BaseModel):
    items: list[SourceDocumentHistoryItem]


class SourceDocumentReviewQueueItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source_channel: SourceChannel
    original_filename: str
    content_type: str
    file_size_bytes: int
    evidence_type_hint: EvidenceTypeHint
    processing_status: ProcessingStatus
    storage_status: StorageStatus
    received_at: datetime


class SourceDocumentReviewQueueRead(BaseModel):
    items: list[SourceDocumentReviewQueueItem]


class SourceDocumentSoftDeleteRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    deletion_reason: str | None = None

    @field_validator("deletion_reason")
    @classmethod
    def normalize_deletion_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized_value = value.strip()
        return normalized_value or None


class SourceDocumentSoftDeleteRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: UUID
    deleted_at: datetime
    deleted_by_user_id: UUID
    deletion_reason: str | None
    audit_event_name: str = SOURCE_DOCUMENT_SOFT_DELETED_AUDIT_EVENT_NAME


class SourceDocumentReviewConfirmRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    confirmation_note: str | None = Field(default=None, max_length=512)

    @field_validator("confirmation_note")
    @classmethod
    def normalize_confirmation_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized_value = value.strip()
        return normalized_value or None


class SourceDocumentReviewDecisionRead(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        from_attributes=True,
        populate_by_name=True,
    )

    id: UUID
    source_document_id: UUID
    decision_type: str
    previous_processing_status: ProcessingStatus
    new_processing_status: ProcessingStatus
    decided_by_user_id: UUID
    decided_at: datetime
    confirmation_note: str | None
    audit_event_name: str = SOURCE_DOCUMENT_REVIEW_DECISION_CONFIRMED_AUDIT_EVENT_NAME


class SourceDocumentReviewCorrectionFields(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    document_type: str | None = None
    invoice_fiscal_type: str | None = None
    invoice_number: str | None = None
    document_date: str | None = None
    counterparty_name: str | None = None
    counterparty_tax_id: str | None = None
    total_amount: float | None = None
    currency: str | None = None

    @field_validator(
        "document_type",
        "invoice_fiscal_type",
        "invoice_number",
        "document_date",
        "counterparty_name",
        "counterparty_tax_id",
        mode="before",
    )
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str):
            normalized_value = value.strip()
            return normalized_value or None
        return value

    @field_validator("currency", mode="before")
    @classmethod
    def normalize_currency(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str):
            normalized_value = value.strip().upper()
            return normalized_value or None
        return value


class SourceDocumentReviewCorrectionRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    correction_reason: str | None = Field(default=None, max_length=512)
    fields: SourceDocumentReviewCorrectionFields

    @field_validator("correction_reason")
    @classmethod
    def normalize_correction_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized_value = value.strip()
        return normalized_value or None


class SourceDocumentReviewCorrectionFieldChangeRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    previous_value: object | None
    new_value: object | None


class SourceDocumentReviewCorrectionRead(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        from_attributes=True,
        populate_by_name=True,
    )

    id: UUID
    source_document_id: UUID
    correction_version: int
    corrected_by_user_id: UUID
    corrected_at: datetime
    correction_reason: str | None
    schema_version: str
    corrected_result: dict[str, object]
    field_changes: dict[str, SourceDocumentReviewCorrectionFieldChangeRead]
    base_extraction_reference: dict[str, object] | None
    audit_event_name: str = SOURCE_DOCUMENT_REVIEW_CORRECTION_APPLIED_AUDIT_EVENT_NAME


class SourceDocumentReviewRejectRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    rejection_reason: ReviewRejectionReason
    rejection_note: str | None = Field(default=None, max_length=512)

    @field_validator("rejection_note")
    @classmethod
    def normalize_rejection_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized_value = value.strip()
        return normalized_value or None


class SourceDocumentReviewRejectionRead(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        from_attributes=True,
        populate_by_name=True,
    )

    rejection_id: UUID
    source_document_id: UUID
    previous_processing_status: ProcessingStatus
    new_processing_status: ProcessingStatus
    rejected_by_user_id: UUID
    rejected_at: datetime
    rejection_reason: ReviewRejectionReason
    rejection_note: str | None
    audit_event_name: str = SOURCE_DOCUMENT_REVIEW_DECISION_REJECTED_AUDIT_EVENT_NAME


class SourceDocumentEvidenceObjectRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: UUID
    object_role: str
    content_type: str
    content_length_bytes: int
    checksum: str
    stored_at: datetime


class SourceDocumentEvidenceAccessRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    available: bool
    reason: str


class SourceDocumentEvidenceAccessRequestRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    available: bool
    access_type: str
    method: str
    url: str
    expires_at: datetime
    expires_in_seconds: int


class SourceDocumentEvidenceRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    status: StorageStatus
    objects: list[SourceDocumentEvidenceObjectRead]
    access: SourceDocumentEvidenceAccessRead


class SourceDocumentExtractionSummaryRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    document_type: str | None
    invoice_fiscal_type: str | None
    overall_confidence: float | None
    field_count: int


class SourceDocumentExtractionRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    status: str
    result: dict[str, object] | None
    summary: SourceDocumentExtractionSummaryRead


class SourceDocumentReviewRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    recommendation_level: str | None
    reasons: list[str]
    blocking_reasons: list[str]
    status: str


class SourceDocumentDetailRead(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: UUID
    source_channel: SourceChannel
    original_filename: str
    content_type: str
    file_size_bytes: int
    evidence_type_hint: EvidenceTypeHint
    processing_status: ProcessingStatus
    storage_status: StorageStatus
    received_at: datetime
    uploaded_by_user_id: UUID
    evidence: SourceDocumentEvidenceRead
    extraction: SourceDocumentExtractionRead
    review_correction: SourceDocumentReviewCorrectionRead | None
    review_rejection: SourceDocumentReviewRejectionRead | None
    review: SourceDocumentReviewRead
    warnings: list[object]
    conflicts: list[object]
    missing_fields: list[str]
