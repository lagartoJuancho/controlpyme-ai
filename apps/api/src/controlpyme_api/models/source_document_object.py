from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin


class SourceDocumentObject(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "source_document_objects"
    __table_args__ = (
        UniqueConstraint(
            "source_document_id",
            "object_role",
            name="uq_source_document_objects_document_role",
        ),
        CheckConstraint(
            "content_length_bytes > 0",
            name="ck_source_document_objects_content_length_positive",
        ),
        Index("ix_source_document_objects_company_id", "company_id"),
        Index("ix_source_document_objects_source_document_id", "source_document_id"),
    )

    source_document_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("source_documents.id"),
        nullable=False,
    )
    company_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("companies.id"),
        nullable=False,
    )
    storage_provider: Mapped[str] = mapped_column(String(64), nullable=False)
    storage_bucket: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(1024), nullable=False)
    content_type: Mapped[str] = mapped_column(String(255), nullable=False)
    content_length_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    checksum: Mapped[str] = mapped_column(String(128), nullable=False)
    etag: Mapped[str] = mapped_column(String(255), nullable=False)
    object_role: Mapped[str] = mapped_column(String(64), nullable=False)
    stored_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    source_document = relationship("SourceDocument", back_populates="objects")
