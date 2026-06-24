"""add source document soft delete fields

Revision ID: 20260624_003
Revises: 20260623_002
Create Date: 2026-06-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260624_003"
down_revision: str | None = "20260623_002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "source_documents",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "source_documents",
        sa.Column("deleted_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "source_documents",
        sa.Column("deletion_reason", sa.String(length=512), nullable=True),
    )
    op.create_foreign_key(
        "fk_source_documents_deleted_by_user_id_users",
        "source_documents",
        "users",
        ["deleted_by_user_id"],
        ["id"],
    )
    op.create_index(
        "ix_source_documents_company_deleted_received_at",
        "source_documents",
        ["company_id", "deleted_at", "received_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_source_documents_company_deleted_received_at", table_name="source_documents")
    op.drop_constraint(
        "fk_source_documents_deleted_by_user_id_users",
        "source_documents",
        type_="foreignkey",
    )
    op.drop_column("source_documents", "deletion_reason")
    op.drop_column("source_documents", "deleted_by_user_id")
    op.drop_column("source_documents", "deleted_at")
