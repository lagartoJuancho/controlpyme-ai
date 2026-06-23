"""add source document objects

Revision ID: 20260623_002
Revises: 20260622_001
Create Date: 2026-06-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260623_002"
down_revision: str | None = "20260622_001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "source_document_objects",
        sa.Column("source_document_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("storage_provider", sa.String(length=64), nullable=False),
        sa.Column("storage_bucket", sa.String(length=255), nullable=False),
        sa.Column("storage_key", sa.String(length=1024), nullable=False),
        sa.Column("content_type", sa.String(length=255), nullable=False),
        sa.Column("content_length_bytes", sa.BigInteger(), nullable=False),
        sa.Column("checksum", sa.String(length=128), nullable=False),
        sa.Column("etag", sa.String(length=255), nullable=False),
        sa.Column("object_role", sa.String(length=64), nullable=False),
        sa.Column("stored_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "content_length_bytes > 0",
            name="ck_source_document_objects_content_length_positive",
        ),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["source_document_id"], ["source_documents.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "source_document_id",
            "object_role",
            name="uq_source_document_objects_document_role",
        ),
    )
    op.create_index(
        "ix_source_document_objects_company_id",
        "source_document_objects",
        ["company_id"],
    )
    op.create_index(
        "ix_source_document_objects_source_document_id",
        "source_document_objects",
        ["source_document_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_source_document_objects_source_document_id",
        table_name="source_document_objects",
    )
    op.drop_index("ix_source_document_objects_company_id", table_name="source_document_objects")
    op.drop_table("source_document_objects")
