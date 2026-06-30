"""add source document review rejections

Revision ID: 20260630_006
Revises: 20260630_005
Create Date: 2026-06-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260630_006"
down_revision: str | None = "20260630_005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

processing_status_enum = postgresql.ENUM(
    "uploaded",
    "stored",
    "processing",
    "processed",
    "review_recommended",
    "review_required",
    "failed",
    "rejected",
    name="processing_status",
    create_type=False,
)


def upgrade() -> None:
    op.create_table(
        "source_document_review_rejections",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("rejected_by_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("rejected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("rejection_reason", sa.String(length=64), nullable=False),
        sa.Column("rejection_note", sa.String(length=512), nullable=True),
        sa.Column("previous_processing_status", processing_status_enum, nullable=False),
        sa.Column("new_processing_status", processing_status_enum, nullable=False),
        sa.Column("audit_event_name", sa.String(length=64), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["rejected_by_user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["source_document_id"], ["source_documents.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "source_document_id",
            name="uq_source_document_review_rejections_source_document_id",
        ),
    )
    op.create_index(
        "ix_source_document_review_rejections_company_id",
        "source_document_review_rejections",
        ["company_id"],
    )
    op.create_index(
        "ix_source_document_review_rejections_source_document_id",
        "source_document_review_rejections",
        ["source_document_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_source_document_review_rejections_source_document_id",
        table_name="source_document_review_rejections",
    )
    op.drop_index(
        "ix_source_document_review_rejections_company_id",
        table_name="source_document_review_rejections",
    )
    op.drop_table("source_document_review_rejections")
