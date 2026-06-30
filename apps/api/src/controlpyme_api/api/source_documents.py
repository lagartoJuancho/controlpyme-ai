from typing import Annotated, Any
from uuid import UUID

from fastapi import (
    APIRouter,
    Body,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from sqlalchemy.orm import Session

from controlpyme_api.api.dependencies import get_db, get_storage_provider
from controlpyme_api.config.settings import get_settings
from controlpyme_api.models.enums import ProcessingStatus
from controlpyme_api.schemas.source_documents import (
    ManualUploadValidationError,
    SourceDocumentDetailRead,
    SourceDocumentEvidenceAccessRequestRead,
    SourceDocumentHistoryItem,
    SourceDocumentHistoryRead,
    SourceDocumentRead,
    SourceDocumentReviewConfirmRequest,
    SourceDocumentReviewCorrectionRead,
    SourceDocumentReviewCorrectionRequest,
    SourceDocumentReviewDecisionRead,
    SourceDocumentReviewQueueItem,
    SourceDocumentReviewQueueRead,
    SourceDocumentReviewRejectionRead,
    SourceDocumentReviewRejectRequest,
    SourceDocumentSoftDeleteRead,
    SourceDocumentSoftDeleteRequest,
    build_manual_upload_validation_detail,
    validate_manual_upload_source_document_payload,
    validation_issue,
)
from controlpyme_api.services.active_context import (
    ActiveContext,
    ActiveContextUnavailableError,
    resolve_active_context,
)
from controlpyme_api.services.source_documents import (
    DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
    REVIEW_QUEUE_PROCESSING_STATUSES,
    EvidenceAccessReferenceError,
    SourceDocumentNotFoundError,
    SourceDocumentObjectNotFoundError,
    SourceDocumentReviewConfirmationInvalidStatusError,
    SourceDocumentReviewCorrectionInvalidStatusError,
    SourceDocumentReviewRejectionAlreadyConfirmedError,
    SourceDocumentReviewRejectionInvalidStatusError,
    StorageWriteError,
    confirm_source_document_review_decision,
    create_manual_upload_source_document,
    create_manual_upload_source_document_with_evidence,
    create_source_document_evidence_access,
    create_source_document_review_correction,
    create_source_document_review_rejection,
    get_source_document_detail,
    list_manual_upload_source_documents,
    list_review_queue_source_documents,
    soft_delete_source_document_reference,
)
from controlpyme_api.storage.provider import StorageProvider

router = APIRouter(prefix="/source-documents", tags=["source-documents"])


def resolve_request_active_context(session: Session) -> ActiveContext:
    try:
        return resolve_active_context(session)
    except ActiveContextUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="active_context_not_available",
        ) from exc


@router.delete(
    "/{source_document_id}",
    response_model=SourceDocumentSoftDeleteRead,
)
def soft_delete_source_document(
    source_document_id: UUID,
    session: Annotated[Session, Depends(get_db)],
    payload: Annotated[SourceDocumentSoftDeleteRequest | None, Body()] = None,
) -> SourceDocumentSoftDeleteRead:
    active_context = resolve_request_active_context(session)
    try:
        return soft_delete_source_document_reference(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
            deletion_reason=payload.deletion_reason if payload else None,
        )
    except SourceDocumentNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="source_document_not_found",
        ) from exc


@router.get(
    "/review-queue",
    response_model=SourceDocumentReviewQueueRead,
)
def list_source_document_review_queue(
    session: Annotated[Session, Depends(get_db)],
    status_filter: Annotated[
        ProcessingStatus | None,
        Query(alias="status"),
    ] = None,
    limit: Annotated[int, Query(ge=1)] = DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
) -> SourceDocumentReviewQueueRead:
    if status_filter is not None and status_filter not in REVIEW_QUEUE_PROCESSING_STATUSES:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "invalid_review_queue_status",
                "allowed_values": sorted(item.value for item in REVIEW_QUEUE_PROCESSING_STATUSES),
            },
        )

    active_context = resolve_request_active_context(session)
    source_documents = list_review_queue_source_documents(
        session=session,
        active_context=active_context,
        limit=limit,
        processing_status=status_filter,
    )
    return SourceDocumentReviewQueueRead(
        items=[
            SourceDocumentReviewQueueItem.model_validate(source_document)
            for source_document in source_documents
        ]
    )


@router.get(
    "/{source_document_id}/detail",
    response_model=SourceDocumentDetailRead,
)
def read_source_document_detail(
    source_document_id: UUID,
    session: Annotated[Session, Depends(get_db)],
) -> SourceDocumentDetailRead:
    active_context = resolve_request_active_context(session)
    try:
        return get_source_document_detail(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
        )
    except SourceDocumentNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="source_document_not_found",
        ) from exc


@router.post(
    "/{source_document_id}/review/corrections",
    response_model=SourceDocumentReviewCorrectionRead,
)
def create_source_document_review_correction_endpoint(
    source_document_id: UUID,
    payload: SourceDocumentReviewCorrectionRequest,
    session: Annotated[Session, Depends(get_db)],
) -> SourceDocumentReviewCorrectionRead:
    active_context = resolve_request_active_context(session)
    try:
        return create_source_document_review_correction(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
            payload=payload,
        )
    except SourceDocumentNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="source_document_not_found",
        ) from exc
    except SourceDocumentReviewCorrectionInvalidStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "invalid_review_correction_status",
                "processing_status": exc.processing_status.value,
                "allowed_values": sorted(item.value for item in REVIEW_QUEUE_PROCESSING_STATUSES),
            },
        ) from exc


@router.post(
    "/{source_document_id}/review/reject",
    response_model=SourceDocumentReviewRejectionRead,
)
def reject_source_document_review(
    source_document_id: UUID,
    payload: SourceDocumentReviewRejectRequest,
    session: Annotated[Session, Depends(get_db)],
) -> SourceDocumentReviewRejectionRead:
    active_context = resolve_request_active_context(session)
    try:
        return create_source_document_review_rejection(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
            payload=payload,
        )
    except SourceDocumentNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="source_document_not_found",
        ) from exc
    except SourceDocumentReviewRejectionAlreadyConfirmedError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "document_already_confirmed"},
        ) from exc
    except SourceDocumentReviewRejectionInvalidStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "invalid_review_rejection_status",
                "processing_status": exc.processing_status.value,
                "allowed_values": sorted(item.value for item in REVIEW_QUEUE_PROCESSING_STATUSES),
            },
        ) from exc


@router.post(
    "/{source_document_id}/review/confirm",
    response_model=SourceDocumentReviewDecisionRead,
)
def confirm_source_document_review(
    source_document_id: UUID,
    session: Annotated[Session, Depends(get_db)],
    payload: Annotated[SourceDocumentReviewConfirmRequest | None, Body()] = None,
) -> SourceDocumentReviewDecisionRead:
    active_context = resolve_request_active_context(session)
    try:
        return confirm_source_document_review_decision(
            session=session,
            active_context=active_context,
            source_document_id=source_document_id,
            confirmation_note=payload.confirmation_note if payload else None,
        )
    except SourceDocumentNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="source_document_not_found",
        ) from exc
    except SourceDocumentReviewConfirmationInvalidStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "invalid_review_confirmation_status",
                "processing_status": exc.processing_status.value,
                "allowed_values": sorted(item.value for item in REVIEW_QUEUE_PROCESSING_STATUSES),
            },
        ) from exc


@router.post(
    "/{source_document_id}/evidence/{object_id}/access",
    response_model=SourceDocumentEvidenceAccessRequestRead,
)
async def create_source_document_evidence_access_reference(
    request: Request,
    source_document_id: UUID,
    object_id: UUID,
    session: Annotated[Session, Depends(get_db)],
    storage_provider: Annotated[StorageProvider, Depends(get_storage_provider)],
) -> SourceDocumentEvidenceAccessRequestRead:
    if request.query_params or (await request.body()).strip():
        raise HTTPException(
            status_code=422,
            detail={"code": "evidence_access_request_does_not_accept_client_scope"},
        )

    active_context = resolve_request_active_context(session)
    try:
        return create_source_document_evidence_access(
            session=session,
            storage_provider=storage_provider,
            active_context=active_context,
            source_document_id=source_document_id,
            object_id=object_id,
            expires_in_seconds=get_settings().storage_access_url_ttl_seconds,
        )
    except (SourceDocumentNotFoundError, SourceDocumentObjectNotFoundError) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="source_document_evidence_not_found",
        ) from exc
    except EvidenceAccessReferenceError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "evidence_access_reference_failed"},
        ) from exc


@router.post(
    "/manual-upload",
    response_model=SourceDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
def register_manual_upload_source_document(
    session: Annotated[Session, Depends(get_db)],
    payload: Annotated[Any, Body()] = None,
) -> SourceDocumentRead:
    try:
        validated_payload = validate_manual_upload_source_document_payload(payload)
    except ManualUploadValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=build_manual_upload_validation_detail(exc.errors),
        ) from exc

    active_context = resolve_request_active_context(session)

    source_document = create_manual_upload_source_document(
        session=session,
        active_context=active_context,
        payload=validated_payload,
    )
    return SourceDocumentRead.model_validate(source_document)


@router.post(
    "/manual-upload/evidence",
    response_model=SourceDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def store_manual_upload_evidence(
    request: Request,
    session: Annotated[Session, Depends(get_db)],
    storage_provider: Annotated[StorageProvider, Depends(get_storage_provider)],
    file: Annotated[UploadFile, File()],
    original_filename: Annotated[str, Form()],
    content_type: Annotated[str, Form()],
    file_size_bytes: Annotated[int, Form()],
    evidence_type_hint: Annotated[str, Form()],
) -> SourceDocumentRead:
    form = await request.form()
    allowed_form_fields = {
        "file",
        "original_filename",
        "content_type",
        "file_size_bytes",
        "evidence_type_hint",
    }
    unexpected_fields = sorted(set(form) - allowed_form_fields)
    if unexpected_fields:
        raise HTTPException(
            status_code=422,
            detail=build_manual_upload_validation_detail(
                [
                    validation_issue(
                        field=field,
                        code="missing_required_metadata",
                        message="Unsupported manual upload metadata field.",
                    )
                    for field in unexpected_fields
                ]
            ),
        )

    try:
        validated_payload = validate_manual_upload_source_document_payload(
            {
                "original_filename": original_filename,
                "content_type": content_type,
                "file_size_bytes": file_size_bytes,
                "evidence_type_hint": evidence_type_hint,
            }
        )
    except ManualUploadValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=build_manual_upload_validation_detail(exc.errors),
        ) from exc

    active_context = resolve_request_active_context(session)
    file_content = await file.read()
    try:
        source_document = create_manual_upload_source_document_with_evidence(
            session=session,
            storage_provider=storage_provider,
            active_context=active_context,
            payload=validated_payload,
            file_content=file_content,
        )
    except StorageWriteError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "code": "storage_write_failed",
                "source_document_id": str(exc.source_document_id),
            },
        ) from exc

    return SourceDocumentRead.model_validate(source_document)


@router.get(
    "/manual-upload/history",
    response_model=SourceDocumentHistoryRead,
)
def list_manual_upload_source_document_history(
    session: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1)] = DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
) -> SourceDocumentHistoryRead:
    active_context = resolve_request_active_context(session)
    source_documents = list_manual_upload_source_documents(
        session=session,
        active_context=active_context,
        limit=limit,
    )
    return SourceDocumentHistoryRead(
        items=[
            SourceDocumentHistoryItem.model_validate(source_document)
            for source_document in source_documents
        ]
    )
