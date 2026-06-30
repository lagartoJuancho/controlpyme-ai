from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin


class SourceDocumentReviewCorrection(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "source_document_review_corrections"
    __table_args__ = (
        UniqueConstraint(
            "source_document_id",
            "correction_version",
            name="uq_source_document_review_corrections_document_version",
        ),
        Index("ix_source_document_review_corrections_company_id", "company_id"),
        Index(
            "ix_source_document_review_corrections_source_document_id",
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
    correction_version: Mapped[int] = mapped_column(Integer, nullable=False)
    corrected_by_user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    corrected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    correction_reason: Mapped[str | None] = mapped_column(String(512), nullable=True)
    schema_version: Mapped[str] = mapped_column(String(64), nullable=False)
    corrected_result: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    field_changes: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    base_extraction_reference: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    audit_event_name: Mapped[str] = mapped_column(String(64), nullable=False)

    source_document = relationship("SourceDocument", back_populates="review_corrections")
    company = relationship("Company")
    corrected_by_user = relationship("User")
