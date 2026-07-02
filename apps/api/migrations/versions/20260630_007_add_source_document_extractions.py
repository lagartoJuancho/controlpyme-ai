"""add source document extractions

Revision ID: 20260630_007
Revises: 20260630_006
Create Date: 2026-06-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260630_007"
down_revision: str | None = "20260630_006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

extraction_status_enum = postgresql.ENUM(
    "succeeded",
    "partial",
    "failed",
    name="extraction_status",
    create_type=False,
)


def upgrade() -> None:
    extraction_status_enum.create(op.get_bind(), checkfirst=True)
    op.create_table(
        "source_document_extractions",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_document_object_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("extraction_version", sa.Integer(), nullable=False),
        sa.Column("schema_version", sa.String(length=64), nullable=False),
        sa.Column("extraction_status", extraction_status_enum, nullable=False),
        sa.Column("extraction_result", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("provider_metadata", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("document_type", sa.String(length=64), nullable=True),
        sa.Column("invoice_fiscal_type", sa.String(length=64), nullable=True),
        sa.Column("overall_confidence", sa.Float(), nullable=True),
        sa.Column("field_count", sa.Integer(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("failed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_code", sa.String(length=64), nullable=True),
        sa.Column("error_message", sa.String(length=512), nullable=True),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["source_document_id"], ["source_documents.id"]),
        sa.ForeignKeyConstraint(["source_document_object_id"], ["source_document_objects.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "source_document_id",
            "extraction_version",
            name="uq_source_document_extractions_document_version",
        ),
        sa.CheckConstraint(
            "extraction_version >= 1",
            name="ck_source_document_extractions_version_positive",
        ),
        sa.CheckConstraint(
            "field_count >= 0",
            name="ck_source_document_extractions_field_count_non_negative",
        ),
        sa.CheckConstraint(
            "(extraction_status = 'failed' AND extraction_result IS NULL "
            "AND completed_at IS NULL AND failed_at IS NOT NULL) OR "
            "(extraction_status IN ('succeeded', 'partial') "
            "AND extraction_result IS NOT NULL "
            "AND completed_at IS NOT NULL AND failed_at IS NULL)",
            name="ck_source_document_extractions_status_lifecycle",
        ),
    )
    op.create_index(
        "ix_source_document_extractions_company_id",
        "source_document_extractions",
        ["company_id"],
    )
    op.create_index(
        "ix_source_document_extractions_source_document_id",
        "source_document_extractions",
        ["source_document_id"],
    )
    op.create_index(
        "ix_source_document_extractions_source_document_object_id",
        "source_document_extractions",
        ["source_document_object_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_source_document_extractions_source_document_object_id",
        table_name="source_document_extractions",
    )
    op.drop_index(
        "ix_source_document_extractions_source_document_id",
        table_name="source_document_extractions",
    )
    op.drop_index(
        "ix_source_document_extractions_company_id",
        table_name="source_document_extractions",
    )
    op.drop_table("source_document_extractions")
    extraction_status_enum.drop(op.get_bind(), checkfirst=True)
