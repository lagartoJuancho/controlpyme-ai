from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, CheckConstraint, DateTime, Enum, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin
from controlpyme_api.models.enums import (
    EvidenceTypeHint,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
    enum_values,
)


class SourceDocument(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "source_documents"
    __table_args__ = (
        CheckConstraint("file_size_bytes >= 0", name="ck_source_documents_file_size_non_negative"),
        Index("ix_source_documents_company_id", "company_id"),
        Index("ix_source_documents_uploaded_by_user_id", "uploaded_by_user_id"),
        Index("ix_source_documents_company_received_at", "company_id", "received_at"),
        Index(
            "ix_source_documents_company_deleted_received_at",
            "company_id",
            "deleted_at",
            "received_at",
        ),
    )

    company_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("companies.id"),
        nullable=False,
    )
    uploaded_by_user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    source_channel: Mapped[SourceChannel] = mapped_column(
        Enum(SourceChannel, name="source_channel", values_callable=enum_values),
        nullable=False,
    )
    original_filename: Mapped[str] = mapped_column(String(512), nullable=False)
    content_type: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    evidence_type_hint: Mapped[EvidenceTypeHint] = mapped_column(
        Enum(EvidenceTypeHint, name="evidence_type_hint", values_callable=enum_values),
        nullable=False,
    )
    processing_status: Mapped[ProcessingStatus] = mapped_column(
        Enum(ProcessingStatus, name="processing_status", values_callable=enum_values),
        nullable=False,
    )
    storage_status: Mapped[StorageStatus] = mapped_column(
        Enum(StorageStatus, name="storage_status", values_callable=enum_values),
        nullable=False,
    )
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_by_user_id: Mapped[UUID | None] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=True,
    )
    deletion_reason: Mapped[str | None] = mapped_column(String(512), nullable=True)

    company = relationship("Company", back_populates="source_documents")
    uploaded_by_user = relationship(
        "User",
        back_populates="uploaded_source_documents",
        foreign_keys=[uploaded_by_user_id],
    )
    deleted_by_user = relationship("User", foreign_keys=[deleted_by_user_id])
    objects = relationship("SourceDocumentObject", back_populates="source_document")
    review_corrections = relationship(
        "SourceDocumentReviewCorrection",
        back_populates="source_document",
    )
    review_decisions = relationship(
        "SourceDocumentReviewDecision",
        back_populates="source_document",
    )
    review_rejections = relationship(
        "SourceDocumentReviewRejection",
        back_populates="source_document",
    )
    extractions = relationship(
        "SourceDocumentExtraction",
        back_populates="source_document",
    )
