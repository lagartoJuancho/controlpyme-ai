from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from controlpyme_api.api.dependencies import get_db
from controlpyme_api.schemas.source_documents import (
    ManualUploadSourceDocumentCreate,
    SourceDocumentRead,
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
    payload: ManualUploadSourceDocumentCreate,
    session: Annotated[Session, Depends(get_db)],
) -> SourceDocumentRead:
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
        payload=payload,
    )
    return SourceDocumentRead.model_validate(source_document)
