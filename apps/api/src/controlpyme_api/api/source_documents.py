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
from controlpyme_api.schemas.source_documents import (
    ManualUploadValidationError,
    SourceDocumentDetailRead,
    SourceDocumentHistoryItem,
    SourceDocumentHistoryRead,
    SourceDocumentRead,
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
    SourceDocumentNotFoundError,
    StorageWriteError,
    create_manual_upload_source_document,
    create_manual_upload_source_document_with_evidence,
    get_source_document_detail,
    list_manual_upload_source_documents,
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
