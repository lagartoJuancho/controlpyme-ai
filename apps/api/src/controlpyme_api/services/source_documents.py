from pathlib import PurePath
from typing import cast
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from controlpyme_api.database.base import utc_now
from controlpyme_api.models.enums import ProcessingStatus, SourceChannel, StorageStatus
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.models.source_document_extraction import SourceDocumentExtraction
from controlpyme_api.models.source_document_object import SourceDocumentObject
from controlpyme_api.models.source_document_review_correction import SourceDocumentReviewCorrection
from controlpyme_api.models.source_document_review_decision import SourceDocumentReviewDecision
from controlpyme_api.models.source_document_review_rejection import SourceDocumentReviewRejection
from controlpyme_api.schemas.source_documents import (
    SOURCE_DOCUMENT_REVIEW_CORRECTION_APPLIED_AUDIT_EVENT_NAME,
    SOURCE_DOCUMENT_REVIEW_CORRECTION_SCHEMA_VERSION,
    SOURCE_DOCUMENT_REVIEW_DECISION_REJECTED_AUDIT_EVENT_NAME,
    ManualUploadSourceDocumentCreate,
    ReviewRejectionReason,
    SourceDocumentDetailRead,
    SourceDocumentEvidenceAccessRead,
    SourceDocumentEvidenceAccessRequestRead,
    SourceDocumentEvidenceObjectRead,
    SourceDocumentEvidenceRead,
    SourceDocumentReviewCorrectionRead,
    SourceDocumentReviewCorrectionRequest,
    SourceDocumentReviewDecisionRead,
    SourceDocumentReviewRead,
    SourceDocumentReviewRejectionRead,
    SourceDocumentReviewRejectRequest,
    SourceDocumentSoftDeleteRead,
)
from controlpyme_api.services.active_context import ActiveContext
from controlpyme_api.services.source_document_extractions import (
    derive_detail_extraction_artifacts,
    get_latest_source_document_extraction,
)
from controlpyme_api.storage.provider import (
    ControlledAccessReference,
    PutObjectRequest,
    StorageObjectReference,
    StorageProvider,
)

DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT = 20
MAX_SOURCE_DOCUMENT_HISTORY_LIMIT = 50
ORIGINAL_OBJECT_ROLE = "original"
REVIEW_CONFIRM_DECISION_TYPE = "confirm"
REVIEW_QUEUE_PROCESSING_STATUSES = frozenset(
    {
        ProcessingStatus.REVIEW_REQUIRED,
        ProcessingStatus.REVIEW_RECOMMENDED,
    }
)


class StorageWriteError(RuntimeError):
    def __init__(self, source_document_id: UUID) -> None:
        self.source_document_id = source_document_id
        super().__init__("storage_write_failed")


class SourceDocumentNotFoundError(RuntimeError):
    def __init__(self, source_document_id: UUID) -> None:
        self.source_document_id = source_document_id
        super().__init__("source_document_not_found")


class SourceDocumentObjectNotFoundError(RuntimeError):
    def __init__(self, source_document_id: UUID, object_id: UUID) -> None:
        self.source_document_id = source_document_id
        self.object_id = object_id
        super().__init__("source_document_object_not_found")


class EvidenceAccessReferenceError(RuntimeError):
    def __init__(self, source_document_id: UUID, object_id: UUID) -> None:
        self.source_document_id = source_document_id
        self.object_id = object_id
        super().__init__("evidence_access_reference_failed")


class SourceDocumentReviewConfirmationInvalidStatusError(RuntimeError):
    def __init__(self, source_document_id: UUID, processing_status: ProcessingStatus) -> None:
        self.source_document_id = source_document_id
        self.processing_status = processing_status
        super().__init__("invalid_review_confirmation_status")


class SourceDocumentReviewCorrectionInvalidStatusError(RuntimeError):
    def __init__(self, source_document_id: UUID, processing_status: ProcessingStatus) -> None:
        self.source_document_id = source_document_id
        self.processing_status = processing_status
        super().__init__("invalid_review_correction_status")


class SourceDocumentReviewRejectionInvalidStatusError(RuntimeError):
    def __init__(self, source_document_id: UUID, processing_status: ProcessingStatus) -> None:
        self.source_document_id = source_document_id
        self.processing_status = processing_status
        super().__init__("invalid_review_rejection_status")


class SourceDocumentReviewRejectionAlreadyConfirmedError(RuntimeError):
    def __init__(self, source_document_id: UUID) -> None:
        self.source_document_id = source_document_id
        super().__init__("document_already_confirmed")


def build_controlled_access_response_url(
    access_reference: ControlledAccessReference,
    object_id: UUID,
) -> str:
    if access_reference.access_url.startswith("memory://"):
        return f"memory://controlled-evidence-access/{object_id}"
    return access_reference.access_url


def create_manual_upload_source_document(
    session: Session,
    active_context: ActiveContext,
    payload: ManualUploadSourceDocumentCreate,
) -> SourceDocument:
    source_document = SourceDocument(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        source_channel=SourceChannel.MANUAL_UPLOAD,
        original_filename=payload.original_filename,
        content_type=payload.content_type,
        file_size_bytes=payload.file_size_bytes,
        evidence_type_hint=payload.evidence_type_hint,
        processing_status=ProcessingStatus.UPLOADED,
        storage_status=StorageStatus.NOT_STORED,
        received_at=utc_now(),
    )
    session.add(source_document)
    session.commit()
    session.refresh(source_document)
    return source_document


def build_original_evidence_object_key(source_document: SourceDocument) -> str:
    extension = PurePath(source_document.original_filename).suffix.lower()
    opaque_object_id = uuid4()
    return (
        f"companies/{source_document.company_id}/source-documents/{source_document.id}/"
        f"{ORIGINAL_OBJECT_ROLE}/{opaque_object_id}{extension}"
    )


def create_manual_upload_source_document_with_evidence(
    session: Session,
    storage_provider: StorageProvider,
    active_context: ActiveContext,
    payload: ManualUploadSourceDocumentCreate,
    file_content: bytes,
) -> SourceDocument:
    source_document = SourceDocument(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        source_channel=SourceChannel.MANUAL_UPLOAD,
        original_filename=payload.original_filename,
        content_type=payload.content_type,
        file_size_bytes=payload.file_size_bytes,
        evidence_type_hint=payload.evidence_type_hint,
        processing_status=ProcessingStatus.UPLOADED,
        storage_status=StorageStatus.PENDING,
        received_at=utc_now(),
    )
    session.add(source_document)
    session.flush()

    try:
        stored_object = storage_provider.put_object(
            PutObjectRequest(
                key=build_original_evidence_object_key(source_document),
                content=file_content,
                content_type=payload.content_type,
                content_length=payload.file_size_bytes,
                metadata={
                    "source_document_id": str(source_document.id),
                    "company_id": str(active_context.company.id),
                    "object_role": ORIGINAL_OBJECT_ROLE,
                },
            )
        )
    except Exception as exc:
        source_document.storage_status = StorageStatus.FAILED
        source_document.processing_status = ProcessingStatus.UPLOADED
        session.commit()
        raise StorageWriteError(source_document.id) from exc

    source_document_object = SourceDocumentObject(
        source_document_id=source_document.id,
        company_id=active_context.company.id,
        storage_provider=stored_object.reference.provider,
        storage_bucket=stored_object.reference.bucket,
        storage_key=stored_object.reference.key,
        content_type=stored_object.content_type,
        content_length_bytes=stored_object.content_length,
        checksum=stored_object.checksum,
        etag=stored_object.etag,
        object_role=ORIGINAL_OBJECT_ROLE,
        stored_at=stored_object.created_at,
    )
    session.add(source_document_object)
    source_document.storage_status = StorageStatus.STORED
    source_document.processing_status = ProcessingStatus.STORED
    session.commit()
    session.refresh(source_document)
    return source_document


def normalize_source_document_history_limit(limit: int) -> int:
    return min(limit, MAX_SOURCE_DOCUMENT_HISTORY_LIMIT)


def sort_source_document_history_items(
    source_documents: list[SourceDocument],
) -> list[SourceDocument]:
    return sorted(
        source_documents,
        key=lambda source_document: (
            source_document.received_at,
            str(source_document.id),
        ),
        reverse=True,
    )


def filter_source_document_history_items(
    source_documents: list[SourceDocument],
    company_id: UUID,
    limit: int,
) -> list[SourceDocument]:
    normalized_limit = normalize_source_document_history_limit(limit)
    company_source_documents = [
        source_document
        for source_document in source_documents
        if source_document.company_id == company_id and source_document.deleted_at is None
    ]
    return sort_source_document_history_items(company_source_documents)[:normalized_limit]


def filter_source_document_review_queue_items(
    source_documents: list[SourceDocument],
    company_id: UUID,
    limit: int,
    processing_status: ProcessingStatus | None = None,
) -> list[SourceDocument]:
    normalized_limit = normalize_source_document_history_limit(limit)
    allowed_processing_statuses = (
        {processing_status} if processing_status is not None else REVIEW_QUEUE_PROCESSING_STATUSES
    )
    company_source_documents = [
        source_document
        for source_document in source_documents
        if source_document.company_id == company_id
        and source_document.deleted_at is None
        and source_document.processing_status in allowed_processing_statuses
    ]
    return sort_source_document_history_items(company_source_documents)[:normalized_limit]


def list_manual_upload_source_documents(
    session: Session,
    active_context: ActiveContext,
    limit: int = DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
) -> list[SourceDocument]:
    normalized_limit = normalize_source_document_history_limit(limit)
    statement = (
        select(SourceDocument)
        .where(SourceDocument.company_id == active_context.company.id)
        .where(SourceDocument.deleted_at.is_(None))
        .order_by(SourceDocument.received_at.desc(), SourceDocument.id.desc())
        .limit(normalized_limit)
    )
    return list(session.scalars(statement))


def list_review_queue_source_documents(
    session: Session,
    active_context: ActiveContext,
    limit: int = DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
    processing_status: ProcessingStatus | None = None,
) -> list[SourceDocument]:
    normalized_limit = normalize_source_document_history_limit(limit)
    allowed_processing_statuses = (
        {processing_status} if processing_status is not None else REVIEW_QUEUE_PROCESSING_STATUSES
    )
    statement = (
        select(SourceDocument)
        .where(SourceDocument.company_id == active_context.company.id)
        .where(SourceDocument.deleted_at.is_(None))
        .where(SourceDocument.processing_status.in_(allowed_processing_statuses))
        .order_by(SourceDocument.received_at.desc(), SourceDocument.id.desc())
        .limit(normalized_limit)
        .execution_options(
            controlpyme_list="review_queue",
            processing_status=processing_status,
        )
    )
    return list(session.scalars(statement))


def build_source_document_detail_read(
    source_document: SourceDocument,
    latest_review_correction: SourceDocumentReviewCorrection | None = None,
    review_rejection: SourceDocumentReviewRejection | None = None,
    latest_extraction: SourceDocumentExtraction | None = None,
) -> SourceDocumentDetailRead:
    evidence_objects = [
        SourceDocumentEvidenceObjectRead(
            id=source_document_object.id,
            object_role=source_document_object.object_role,
            content_type=source_document_object.content_type,
            content_length_bytes=source_document_object.content_length_bytes,
            checksum=source_document_object.checksum,
            stored_at=source_document_object.stored_at,
        )
        for source_document_object in sorted(
            source_document.objects,
            key=lambda source_document_object: (
                source_document_object.object_role,
                str(source_document_object.id),
            ),
        )
    ]

    extraction_read, warnings, conflicts, missing_fields = derive_detail_extraction_artifacts(
        latest_extraction
    )

    return SourceDocumentDetailRead(
        id=source_document.id,
        source_channel=source_document.source_channel,
        original_filename=source_document.original_filename,
        content_type=source_document.content_type,
        file_size_bytes=source_document.file_size_bytes,
        evidence_type_hint=source_document.evidence_type_hint,
        processing_status=source_document.processing_status,
        storage_status=source_document.storage_status,
        received_at=source_document.received_at,
        uploaded_by_user_id=source_document.uploaded_by_user_id,
        evidence=SourceDocumentEvidenceRead(
            status=source_document.storage_status,
            objects=evidence_objects,
            access=SourceDocumentEvidenceAccessRead(
                available=False,
                reason="secure_access_not_implemented",
            ),
        ),
        extraction=extraction_read,
        review_correction=(
            build_source_document_review_correction_read(latest_review_correction)
            if latest_review_correction is not None
            else None
        ),
        review_rejection=(
            build_source_document_review_rejection_read(review_rejection)
            if review_rejection is not None
            else None
        ),
        review=SourceDocumentReviewRead(
            recommendation_level=None,
            reasons=[],
            blocking_reasons=[],
            status="not_evaluated",
        ),
        warnings=warnings,
        conflicts=conflicts,
        missing_fields=missing_fields,
    )


def get_source_document_detail(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocumentDetailRead:
    statement = (
        select(SourceDocument)
        .options(selectinload(SourceDocument.objects))
        .where(
            SourceDocument.id == source_document_id,
            SourceDocument.company_id == active_context.company.id,
            SourceDocument.deleted_at.is_(None),
        )
    )
    source_document = session.execute(statement).scalar_one_or_none()
    if source_document is None or source_document.deleted_at is not None:
        raise SourceDocumentNotFoundError(source_document_id)
    latest_review_correction = get_latest_source_document_review_correction(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    review_rejection = find_source_document_review_rejection(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    latest_extraction = get_latest_source_document_extraction(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    return build_source_document_detail_read(
        source_document,
        latest_review_correction,
        review_rejection,
        latest_extraction,
    )


def get_source_document_for_review_correction(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocument | None:
    statement = (
        select(SourceDocument)
        .where(
            SourceDocument.id == source_document_id,
            SourceDocument.company_id == active_context.company.id,
            SourceDocument.deleted_at.is_(None),
        )
        .with_for_update()
    )
    source_document = session.execute(statement).scalar_one_or_none()
    if source_document is None or source_document.deleted_at is not None:
        return None
    return source_document


def get_latest_source_document_review_correction(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocumentReviewCorrection | None:
    statement = (
        select(SourceDocumentReviewCorrection)
        .where(
            SourceDocumentReviewCorrection.company_id == active_context.company.id,
            SourceDocumentReviewCorrection.source_document_id == source_document_id,
        )
        .order_by(SourceDocumentReviewCorrection.correction_version.desc())
        .limit(1)
    )
    return session.execute(statement).scalar_one_or_none()


def source_document_review_correction_fields_to_result(
    *,
    correction_version: int,
    fields: dict[str, object],
    source_document_id: UUID,
) -> dict[str, object]:
    return {
        "schemaVersion": SOURCE_DOCUMENT_REVIEW_CORRECTION_SCHEMA_VERSION,
        "source": "human_review_correction",
        "sourceDocumentId": str(source_document_id),
        "correctionVersion": correction_version,
        "fields": fields,
    }


def calculate_source_document_review_correction_field_changes(
    *,
    latest_review_correction: SourceDocumentReviewCorrection | None,
    new_fields: dict[str, object],
) -> dict[str, dict[str, object | None]]:
    previous_fields: dict[str, object] = {}
    if latest_review_correction is not None:
        previous_fields_candidate = latest_review_correction.corrected_result.get("fields")
        if isinstance(previous_fields_candidate, dict):
            previous_fields = previous_fields_candidate

    field_changes: dict[str, dict[str, object | None]] = {}
    for field_name, new_value in new_fields.items():
        previous_value = previous_fields.get(field_name)
        if previous_value != new_value:
            field_changes[field_name] = {
                "previousValue": previous_value,
                "newValue": new_value,
            }
    return field_changes


def build_source_document_review_correction_read(
    review_correction: SourceDocumentReviewCorrection,
) -> SourceDocumentReviewCorrectionRead:
    return SourceDocumentReviewCorrectionRead.model_validate(review_correction)


def find_source_document_review_rejection(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocumentReviewRejection | None:
    statement = select(SourceDocumentReviewRejection).where(
        SourceDocumentReviewRejection.company_id == active_context.company.id,
        SourceDocumentReviewRejection.source_document_id == source_document_id,
    )
    return session.execute(statement).scalar_one_or_none()


def build_source_document_review_rejection_read(
    review_rejection: SourceDocumentReviewRejection,
) -> SourceDocumentReviewRejectionRead:
    return SourceDocumentReviewRejectionRead(
        rejection_id=review_rejection.id,
        source_document_id=review_rejection.source_document_id,
        previous_processing_status=review_rejection.previous_processing_status,
        new_processing_status=review_rejection.new_processing_status,
        rejected_by_user_id=review_rejection.rejected_by_user_id,
        rejected_at=review_rejection.rejected_at,
        rejection_reason=cast(ReviewRejectionReason, review_rejection.rejection_reason),
        rejection_note=review_rejection.rejection_note,
        audit_event_name=review_rejection.audit_event_name,
    )


def create_source_document_review_correction(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
    payload: SourceDocumentReviewCorrectionRequest,
) -> SourceDocumentReviewCorrectionRead:
    source_document = get_source_document_for_review_correction(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    if source_document is None:
        raise SourceDocumentNotFoundError(source_document_id)

    if source_document.processing_status not in REVIEW_QUEUE_PROCESSING_STATUSES:
        raise SourceDocumentReviewCorrectionInvalidStatusError(
            source_document_id,
            source_document.processing_status,
        )

    latest_review_correction = get_latest_source_document_review_correction(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    correction_version = (
        latest_review_correction.correction_version + 1
        if latest_review_correction is not None
        else 1
    )
    fields = payload.fields.model_dump(by_alias=True)
    field_changes = calculate_source_document_review_correction_field_changes(
        latest_review_correction=latest_review_correction,
        new_fields=fields,
    )
    corrected_result = source_document_review_correction_fields_to_result(
        correction_version=correction_version,
        fields=fields,
        source_document_id=source_document_id,
    )

    review_correction = SourceDocumentReviewCorrection(
        company_id=active_context.company.id,
        source_document_id=source_document_id,
        correction_version=correction_version,
        corrected_by_user_id=active_context.user.id,
        corrected_at=utc_now(),
        correction_reason=payload.correction_reason,
        schema_version=SOURCE_DOCUMENT_REVIEW_CORRECTION_SCHEMA_VERSION,
        corrected_result=corrected_result,
        field_changes=field_changes,
        base_extraction_reference=None,
        audit_event_name=SOURCE_DOCUMENT_REVIEW_CORRECTION_APPLIED_AUDIT_EVENT_NAME,
    )
    session.add(review_correction)
    session.commit()
    session.refresh(review_correction)
    return build_source_document_review_correction_read(review_correction)


def get_source_document_for_review_rejection(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocument | None:
    statement = (
        select(SourceDocument)
        .where(
            SourceDocument.id == source_document_id,
            SourceDocument.company_id == active_context.company.id,
            SourceDocument.deleted_at.is_(None),
        )
        .with_for_update()
    )
    source_document = session.execute(statement).scalar_one_or_none()
    if source_document is None or source_document.deleted_at is not None:
        return None
    return source_document


def create_source_document_review_rejection(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
    payload: SourceDocumentReviewRejectRequest,
) -> SourceDocumentReviewRejectionRead:
    source_document = get_source_document_for_review_rejection(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    if source_document is None:
        raise SourceDocumentNotFoundError(source_document_id)

    existing_rejection = find_source_document_review_rejection(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    if source_document.processing_status == ProcessingStatus.REJECTED:
        if existing_rejection is not None:
            return build_source_document_review_rejection_read(existing_rejection)
        raise SourceDocumentReviewRejectionInvalidStatusError(
            source_document_id,
            source_document.processing_status,
        )

    existing_confirm_decision = find_confirm_review_decision(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    if existing_confirm_decision is not None:
        raise SourceDocumentReviewRejectionAlreadyConfirmedError(source_document_id)

    if source_document.processing_status not in REVIEW_QUEUE_PROCESSING_STATUSES:
        raise SourceDocumentReviewRejectionInvalidStatusError(
            source_document_id,
            source_document.processing_status,
        )

    previous_processing_status = source_document.processing_status
    review_rejection = SourceDocumentReviewRejection(
        company_id=active_context.company.id,
        source_document_id=source_document_id,
        rejected_by_user_id=active_context.user.id,
        rejected_at=utc_now(),
        rejection_reason=payload.rejection_reason,
        rejection_note=payload.rejection_note,
        previous_processing_status=previous_processing_status,
        new_processing_status=ProcessingStatus.REJECTED,
        audit_event_name=SOURCE_DOCUMENT_REVIEW_DECISION_REJECTED_AUDIT_EVENT_NAME,
    )
    session.add(review_rejection)
    source_document.processing_status = ProcessingStatus.REJECTED
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing_rejection = find_source_document_review_rejection(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
        )
        if existing_rejection is not None:
            return build_source_document_review_rejection_read(existing_rejection)
        raise
    session.refresh(review_rejection)
    return build_source_document_review_rejection_read(review_rejection)


def find_confirm_review_decision(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocumentReviewDecision | None:
    statement = select(SourceDocumentReviewDecision).where(
        SourceDocumentReviewDecision.company_id == active_context.company.id,
        SourceDocumentReviewDecision.source_document_id == source_document_id,
        SourceDocumentReviewDecision.decision_type == REVIEW_CONFIRM_DECISION_TYPE,
    )
    return session.execute(statement).scalar_one_or_none()


def get_source_document_for_review_confirmation(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
) -> SourceDocument | None:
    statement = (
        select(SourceDocument)
        .where(
            SourceDocument.id == source_document_id,
            SourceDocument.company_id == active_context.company.id,
            SourceDocument.deleted_at.is_(None),
        )
        .with_for_update()
    )
    source_document = session.execute(statement).scalar_one_or_none()
    if source_document is None or source_document.deleted_at is not None:
        return None
    return source_document


def build_source_document_review_decision_read(
    review_decision: SourceDocumentReviewDecision,
) -> SourceDocumentReviewDecisionRead:
    return SourceDocumentReviewDecisionRead.model_validate(review_decision)


def confirm_source_document_review_decision(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
    confirmation_note: str | None = None,
) -> SourceDocumentReviewDecisionRead:
    source_document = get_source_document_for_review_confirmation(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    if source_document is None:
        raise SourceDocumentNotFoundError(source_document_id)

    existing_decision = find_confirm_review_decision(
        session=session,
        active_context=active_context,
        source_document_id=source_document_id,
    )
    if source_document.processing_status == ProcessingStatus.PROCESSED:
        if existing_decision is not None:
            return build_source_document_review_decision_read(existing_decision)
        raise SourceDocumentReviewConfirmationInvalidStatusError(
            source_document_id,
            source_document.processing_status,
        )

    if source_document.processing_status not in REVIEW_QUEUE_PROCESSING_STATUSES:
        raise SourceDocumentReviewConfirmationInvalidStatusError(
            source_document_id,
            source_document.processing_status,
        )

    previous_processing_status = source_document.processing_status
    decided_at = utc_now()
    review_decision = SourceDocumentReviewDecision(
        company_id=active_context.company.id,
        source_document_id=source_document_id,
        decision_type=REVIEW_CONFIRM_DECISION_TYPE,
        decided_by_user_id=active_context.user.id,
        decided_at=decided_at,
        previous_processing_status=previous_processing_status,
        new_processing_status=ProcessingStatus.PROCESSED,
        confirmation_note=confirmation_note,
    )
    session.add(review_decision)
    source_document.processing_status = ProcessingStatus.PROCESSED
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing_decision = find_confirm_review_decision(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
        )
        if existing_decision is not None:
            return build_source_document_review_decision_read(existing_decision)
        raise
    session.refresh(review_decision)
    return build_source_document_review_decision_read(review_decision)


def soft_delete_source_document_reference(
    session: Session,
    active_context: ActiveContext,
    source_document_id: UUID,
    deletion_reason: str | None = None,
) -> SourceDocumentSoftDeleteRead:
    source_document = session.get(SourceDocument, source_document_id)
    if source_document is None or source_document.company_id != active_context.company.id:
        raise SourceDocumentNotFoundError(source_document_id)

    if source_document.deleted_at is None:
        source_document.deleted_at = utc_now()
        source_document.deleted_by_user_id = active_context.user.id
        source_document.deletion_reason = deletion_reason
        session.commit()

    assert source_document.deleted_at is not None
    assert source_document.deleted_by_user_id is not None

    return SourceDocumentSoftDeleteRead(
        id=source_document.id,
        deleted_at=source_document.deleted_at,
        deleted_by_user_id=source_document.deleted_by_user_id,
        deletion_reason=source_document.deletion_reason,
    )


def create_source_document_evidence_access(
    session: Session,
    storage_provider: StorageProvider,
    active_context: ActiveContext,
    source_document_id: UUID,
    object_id: UUID,
    expires_in_seconds: int,
) -> SourceDocumentEvidenceAccessRequestRead:
    source_document = session.get(SourceDocument, source_document_id)
    if (
        source_document is None
        or source_document.company_id != active_context.company.id
        or source_document.deleted_at is not None
    ):
        raise SourceDocumentNotFoundError(source_document_id)

    source_document_object = session.get(SourceDocumentObject, object_id)
    if (
        source_document_object is None
        or source_document_object.source_document_id != source_document_id
        or source_document_object.company_id != active_context.company.id
    ):
        raise SourceDocumentObjectNotFoundError(source_document_id, object_id)

    try:
        access_reference = storage_provider.create_access_reference(
            StorageObjectReference(
                provider=source_document_object.storage_provider,
                bucket=source_document_object.storage_bucket,
                key=source_document_object.storage_key,
            ),
            expires_in_seconds=expires_in_seconds,
        )
    except Exception as exc:
        raise EvidenceAccessReferenceError(source_document_id, object_id) from exc

    return SourceDocumentEvidenceAccessRequestRead(
        available=True,
        access_type="temporary_reference",
        method=access_reference.method,
        url=build_controlled_access_response_url(access_reference, object_id),
        expires_at=access_reference.expires_at,
        expires_in_seconds=expires_in_seconds,
    )
