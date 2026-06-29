"""add source document review decisions

Revision ID: 20260629_004
Revises: 20260624_003
Create Date: 2026-06-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260629_004"
down_revision: str | None = "20260624_003"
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
        "source_document_review_decisions",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("decision_type", sa.String(length=32), nullable=False),
        sa.Column("decided_by_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "previous_processing_status",
            processing_status_enum,
            nullable=False,
        ),
        sa.Column(
            "new_processing_status",
            processing_status_enum,
            nullable=False,
        ),
        sa.Column("confirmation_note", sa.String(length=512), nullable=True),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "decision_type = 'confirm'",
            name="ck_source_document_review_decisions_decision_type_confirm",
        ),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["decided_by_user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["source_document_id"], ["source_documents.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "source_document_id",
            "decision_type",
            name="uq_source_document_review_decisions_document_decision_type",
        ),
    )
    op.create_index(
        "ix_source_document_review_decisions_company_id",
        "source_document_review_decisions",
        ["company_id"],
    )
    op.create_index(
        "ix_source_document_review_decisions_source_document_id",
        "source_document_review_decisions",
        ["source_document_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_source_document_review_decisions_source_document_id",
        table_name="source_document_review_decisions",
    )
    op.drop_index(
        "ix_source_document_review_decisions_company_id",
        table_name="source_document_review_decisions",
    )
    op.drop_table("source_document_review_decisions")
