from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.orm import Session

from controlpyme_api.api.dependencies import get_db
from controlpyme_api.schemas.source_documents import (
    ManualUploadValidationError,
    SourceDocumentRead,
    build_manual_upload_validation_detail,
    validate_manual_upload_source_document_payload,
)
from controlpyme_api.services.active_context import (
    ActiveContextUnavailableError,
    resolve_active_context,
)
from controlpyme_api.services.source_documents import create_manual_upload_source_document

router = APIRouter(prefix="/source-documents", tags=["source-documents"])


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

    try:
        active_context = resolve_active_context(session)
    except ActiveContextUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="active_context_not_available",
        ) from exc

    source_document = create_manual_upload_source_document(
        session=session,
        active_context=active_context,
        payload=validated_payload,
    )
    return SourceDocumentRead.model_validate(source_document)
