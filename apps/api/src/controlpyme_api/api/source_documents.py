from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from controlpyme_api.api.dependencies import get_db
from controlpyme_api.schemas.source_documents import (
    ManualUploadValidationError,
    SourceDocumentHistoryItem,
    SourceDocumentHistoryRead,
    SourceDocumentRead,
    build_manual_upload_validation_detail,
    validate_manual_upload_source_document_payload,
)
from controlpyme_api.services.active_context import (
    ActiveContext,
    ActiveContextUnavailableError,
    resolve_active_context,
)
from controlpyme_api.services.source_documents import (
    DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
    create_manual_upload_source_document,
    list_manual_upload_source_documents,
)

router = APIRouter(prefix="/source-documents", tags=["source-documents"])


def resolve_request_active_context(session: Session) -> ActiveContext:
    try:
        return resolve_active_context(session)
    except ActiveContextUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="active_context_not_available",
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
