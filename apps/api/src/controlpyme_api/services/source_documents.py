from sqlalchemy.orm import Session

from controlpyme_api.database.base import utc_now
from controlpyme_api.models.enums import ProcessingStatus, SourceChannel, StorageStatus
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.schemas.source_documents import ManualUploadSourceDocumentCreate
from controlpyme_api.services.active_context import ActiveContext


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
