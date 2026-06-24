"""initial persistence baseline

Revision ID: 20260622_001
Revises:
Create Date: 2026-06-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260622_001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


company_status = postgresql.ENUM(
    "active",
    "inactive",
    name="company_status",
    create_type=False,
)
membership_role = postgresql.ENUM("owner", "admin", name="membership_role", create_type=False)
membership_status = postgresql.ENUM(
    "active",
    "inactive",
    name="membership_status",
    create_type=False,
)
source_channel = postgresql.ENUM(
    "manual_upload",
    "whatsapp",
    name="source_channel",
    create_type=False,
)
evidence_type_hint = postgresql.ENUM(
    "invoice",
    "ticket",
    "bank_statement",
    "receipt",
    "unknown",
    name="evidence_type_hint",
    create_type=False,
)
processing_status = postgresql.ENUM(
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
storage_status = postgresql.ENUM(
    "not_stored",
    "pending",
    "stored",
    "failed",
    name="storage_status",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    company_status.create(bind, checkfirst=True)
    membership_role.create(bind, checkfirst=True)
    membership_status.create(bind, checkfirst=True)
    source_channel.create(bind, checkfirst=True)
    evidence_type_hint.create(bind, checkfirst=True)
    processing_status.create(bind, checkfirst=True)
    storage_status.create(bind, checkfirst=True)

    op.create_table(
        "companies",
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("status", company_status, nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "users",
        sa.Column("clerk_user_id", sa.String(length=255), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("display_name", sa.String(length=255), nullable=True),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("clerk_user_id"),
    )

    op.create_table(
        "company_memberships",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role", membership_role, nullable=False),
        sa.Column("status", membership_status, nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "company_id", name="uq_company_memberships_user_company"),
    )
    op.create_index(
        "ix_company_memberships_company_id",
        "company_memberships",
        ["company_id"],
        unique=False,
    )
    op.create_index(
        "ix_company_memberships_user_id",
        "company_memberships",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "source_documents",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("uploaded_by_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_channel", source_channel, nullable=False),
        sa.Column("original_filename", sa.String(length=512), nullable=False),
        sa.Column("content_type", sa.String(length=255), nullable=False),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("evidence_type_hint", evidence_type_hint, nullable=False),
        sa.Column("processing_status", processing_status, nullable=False),
        sa.Column("storage_status", storage_status, nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "file_size_bytes >= 0", name="ck_source_documents_file_size_non_negative"
        ),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["uploaded_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_source_documents_company_id", "source_documents", ["company_id"])
    op.create_index(
        "ix_source_documents_uploaded_by_user_id",
        "source_documents",
        ["uploaded_by_user_id"],
    )
    op.create_index(
        "ix_source_documents_company_received_at",
        "source_documents",
        ["company_id", "received_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_source_documents_company_received_at", table_name="source_documents")
    op.drop_index("ix_source_documents_uploaded_by_user_id", table_name="source_documents")
    op.drop_index("ix_source_documents_company_id", table_name="source_documents")
    op.drop_table("source_documents")

    op.drop_index("ix_company_memberships_user_id", table_name="company_memberships")
    op.drop_index("ix_company_memberships_company_id", table_name="company_memberships")
    op.drop_table("company_memberships")

    op.drop_table("users")
    op.drop_table("companies")

    bind = op.get_bind()
    storage_status.drop(bind, checkfirst=True)
    processing_status.drop(bind, checkfirst=True)
    evidence_type_hint.drop(bind, checkfirst=True)
    source_channel.drop(bind, checkfirst=True)
    membership_status.drop(bind, checkfirst=True)
    membership_role.drop(bind, checkfirst=True)
    company_status.drop(bind, checkfirst=True)
