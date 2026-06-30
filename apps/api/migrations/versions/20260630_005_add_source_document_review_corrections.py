"""add source document review corrections

Revision ID: 20260630_005
Revises: 20260629_004
Create Date: 2026-06-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260630_005"
down_revision: str | None = "20260629_004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "source_document_review_corrections",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("correction_version", sa.Integer(), nullable=False),
        sa.Column("corrected_by_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("corrected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("correction_reason", sa.String(length=512), nullable=True),
        sa.Column("schema_version", sa.String(length=64), nullable=False),
        sa.Column("corrected_result", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("field_changes", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "base_extraction_reference", postgresql.JSONB(astext_type=sa.Text()), nullable=True
        ),
        sa.Column("audit_event_name", sa.String(length=64), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["corrected_by_user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["source_document_id"], ["source_documents.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "source_document_id",
            "correction_version",
            name="uq_source_document_review_corrections_document_version",
        ),
    )
    op.create_index(
        "ix_source_document_review_corrections_company_id",
        "source_document_review_corrections",
        ["company_id"],
    )
    op.create_index(
        "ix_source_document_review_corrections_source_document_id",
        "source_document_review_corrections",
        ["source_document_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_source_document_review_corrections_source_document_id",
        table_name="source_document_review_corrections",
    )
    op.drop_index(
        "ix_source_document_review_corrections_company_id",
        table_name="source_document_review_corrections",
    )
    op.drop_table("source_document_review_corrections")
