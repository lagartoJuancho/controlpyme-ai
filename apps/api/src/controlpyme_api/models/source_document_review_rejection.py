from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin
from controlpyme_api.models.enums import ProcessingStatus, enum_values


class SourceDocumentReviewRejection(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "source_document_review_rejections"
    __table_args__ = (
        UniqueConstraint(
            "source_document_id",
            name="uq_source_document_review_rejections_source_document_id",
        ),
        Index("ix_source_document_review_rejections_company_id", "company_id"),
        Index(
            "ix_source_document_review_rejections_source_document_id",
            "source_document_id",
        ),
    )

    company_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("companies.id"),
        nullable=False,
    )
    source_document_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("source_documents.id"),
        nullable=False,
    )
    rejected_by_user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    rejected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    rejection_reason: Mapped[str] = mapped_column(String(64), nullable=False)
    rejection_note: Mapped[str | None] = mapped_column(String(512), nullable=True)
    previous_processing_status: Mapped[ProcessingStatus] = mapped_column(
        Enum(ProcessingStatus, name="processing_status", values_callable=enum_values),
        nullable=False,
    )
    new_processing_status: Mapped[ProcessingStatus] = mapped_column(
        Enum(ProcessingStatus, name="processing_status", values_callable=enum_values),
        nullable=False,
    )
    audit_event_name: Mapped[str] = mapped_column(String(64), nullable=False)

    source_document = relationship("SourceDocument", back_populates="review_rejections")
    company = relationship("Company")
    rejected_by_user = relationship("User")
