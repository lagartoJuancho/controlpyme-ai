from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from controlpyme_api.database.base import utc_now
from controlpyme_api.models.enums import ProcessingStatus, SourceChannel, StorageStatus
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.schemas.source_documents import ManualUploadSourceDocumentCreate
from controlpyme_api.services.active_context import ActiveContext

DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT = 20
MAX_SOURCE_DOCUMENT_HISTORY_LIMIT = 50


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
        if source_document.company_id == company_id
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
        .order_by(SourceDocument.received_at.desc(), SourceDocument.id.desc())
        .limit(normalized_limit)
    )
    return list(session.scalars(statement))
