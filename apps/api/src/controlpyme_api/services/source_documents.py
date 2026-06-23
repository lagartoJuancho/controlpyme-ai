from pathlib import PurePath
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from controlpyme_api.database.base import utc_now
from controlpyme_api.models.enums import ProcessingStatus, SourceChannel, StorageStatus
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.models.source_document_object import SourceDocumentObject
from controlpyme_api.schemas.source_documents import ManualUploadSourceDocumentCreate
from controlpyme_api.services.active_context import ActiveContext
from controlpyme_api.storage.provider import PutObjectRequest, StorageProvider

DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT = 20
MAX_SOURCE_DOCUMENT_HISTORY_LIMIT = 50
ORIGINAL_OBJECT_ROLE = "original"


class StorageWriteError(RuntimeError):
    def __init__(self, source_document_id: UUID) -> None:
        self.source_document_id = source_document_id
        super().__init__("storage_write_failed")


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
