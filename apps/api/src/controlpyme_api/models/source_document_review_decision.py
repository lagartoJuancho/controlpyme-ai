from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin
from controlpyme_api.models.enums import ProcessingStatus, enum_values


class SourceDocumentReviewDecision(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "source_document_review_decisions"
    __table_args__ = (
        UniqueConstraint(
            "source_document_id",
            "decision_type",
            name="uq_source_document_review_decisions_document_decision_type",
        ),
        CheckConstraint(
            "decision_type = 'confirm'",
            name="ck_source_document_review_decisions_decision_type_confirm",
        ),
        Index("ix_source_document_review_decisions_company_id", "company_id"),
        Index(
            "ix_source_document_review_decisions_source_document_id",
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
    decision_type: Mapped[str] = mapped_column(String(32), nullable=False)
    decided_by_user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    previous_processing_status: Mapped[ProcessingStatus] = mapped_column(
        Enum(ProcessingStatus, name="processing_status", values_callable=enum_values),
        nullable=False,
    )
    new_processing_status: Mapped[ProcessingStatus] = mapped_column(
        Enum(ProcessingStatus, name="processing_status", values_callable=enum_values),
        nullable=False,
    )
    confirmation_note: Mapped[str | None] = mapped_column(String(512), nullable=True)

    source_document = relationship("SourceDocument", back_populates="review_decisions")
    company = relationship("Company")
    decided_by_user = relationship("User")
