from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin
from controlpyme_api.models.enums import ExtractionStatus, enum_values


class SourceDocumentExtraction(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "source_document_extractions"
    __table_args__ = (
        UniqueConstraint(
            "source_document_id",
            "extraction_version",
            name="uq_source_document_extractions_document_version",
        ),
        CheckConstraint(
            "extraction_version >= 1",
            name="ck_source_document_extractions_version_positive",
        ),
        CheckConstraint(
            "field_count >= 0",
            name="ck_source_document_extractions_field_count_non_negative",
        ),
        CheckConstraint(
            "(extraction_status = 'failed' AND extraction_result IS NULL "
            "AND completed_at IS NULL AND failed_at IS NOT NULL) OR "
            "(extraction_status IN ('succeeded', 'partial') "
            "AND extraction_result IS NOT NULL "
            "AND completed_at IS NOT NULL AND failed_at IS NULL)",
            name="ck_source_document_extractions_status_lifecycle",
        ),
        Index("ix_source_document_extractions_company_id", "company_id"),
        Index(
            "ix_source_document_extractions_source_document_id",
            "source_document_id",
        ),
        Index(
            "ix_source_document_extractions_source_document_object_id",
            "source_document_object_id",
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
    source_document_object_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("source_document_objects.id"),
        nullable=False,
    )
    extraction_version: Mapped[int] = mapped_column(Integer, nullable=False)
    schema_version: Mapped[str] = mapped_column(String(64), nullable=False)
    extraction_status: Mapped[ExtractionStatus] = mapped_column(
        Enum(ExtractionStatus, name="extraction_status", values_callable=enum_values),
        nullable=False,
    )
    extraction_result: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    provider_metadata: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    document_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    invoice_fiscal_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    overall_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    field_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(512), nullable=True)

    source_document = relationship("SourceDocument", back_populates="extractions")
    source_document_object = relationship("SourceDocumentObject")
    company = relationship("Company")
