from sqlalchemy import CheckConstraint, Index, UniqueConstraint

import controlpyme_api.models  # noqa: F401
from controlpyme_api.database.base import Base
from controlpyme_api.models.enums import (
    CompanyStatus,
    EvidenceTypeHint,
    ExtractionStatus,
    MembershipRole,
    MembershipStatus,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)


def test_metadata_contains_initial_tables() -> None:
    assert set(Base.metadata.tables) == {
        "companies",
        "users",
        "company_memberships",
        "source_documents",
        "source_document_objects",
        "source_document_extractions",
        "source_document_review_corrections",
        "source_document_review_decisions",
        "source_document_review_rejections",
    }


def test_source_document_required_company_and_uploader_columns() -> None:
    table = Base.metadata.tables["source_documents"]

    assert table.c.company_id.nullable is False
    assert table.c.uploaded_by_user_id.nullable is False
    assert table.c.deleted_at.nullable is True
    assert table.c.deleted_by_user_id.nullable is True
    assert table.c.deletion_reason.nullable is True


def test_critical_constraints_exist() -> None:
    users = Base.metadata.tables["users"]
    memberships = Base.metadata.tables["company_memberships"]
    source_documents = Base.metadata.tables["source_documents"]
    source_document_objects = Base.metadata.tables["source_document_objects"]
    source_document_extractions = Base.metadata.tables["source_document_extractions"]
    source_document_review_corrections = Base.metadata.tables["source_document_review_corrections"]
    source_document_review_decisions = Base.metadata.tables["source_document_review_decisions"]
    source_document_review_rejections = Base.metadata.tables["source_document_review_rejections"]

    user_unique_constraints = [
        constraint for constraint in users.constraints if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"clerk_user_id"} == {column.name for column in constraint.columns}
        for constraint in user_unique_constraints
    )

    membership_unique_constraints = [
        constraint
        for constraint in memberships.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"user_id", "company_id"} == {column.name for column in constraint.columns}
        for constraint in membership_unique_constraints
    )

    source_document_checks = [
        constraint
        for constraint in source_documents.constraints
        if isinstance(constraint, CheckConstraint)
    ]
    assert any(
        constraint.name == "ck_source_documents_file_size_non_negative"
        for constraint in source_document_checks
    )

    source_document_object_unique_constraints = [
        constraint
        for constraint in source_document_objects.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"source_document_id", "object_role"} == {column.name for column in constraint.columns}
        for constraint in source_document_object_unique_constraints
    )
    source_document_extraction_unique_constraints = [
        constraint
        for constraint in source_document_extractions.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"source_document_id", "extraction_version"}
        == {column.name for column in constraint.columns}
        for constraint in source_document_extraction_unique_constraints
    )
    source_document_extraction_checks = [
        constraint
        for constraint in source_document_extractions.constraints
        if isinstance(constraint, CheckConstraint)
    ]
    assert any(
        constraint.name == "ck_source_document_extractions_status_lifecycle"
        for constraint in source_document_extraction_checks
    )
    review_decision_unique_constraints = [
        constraint
        for constraint in source_document_review_decisions.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"source_document_id", "decision_type"} == {column.name for column in constraint.columns}
        for constraint in review_decision_unique_constraints
    )
    review_correction_unique_constraints = [
        constraint
        for constraint in source_document_review_corrections.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"source_document_id", "correction_version"}
        == {column.name for column in constraint.columns}
        for constraint in review_correction_unique_constraints
    )
    review_rejection_unique_constraints = [
        constraint
        for constraint in source_document_review_rejections.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert any(
        {"source_document_id"} == {column.name for column in constraint.columns}
        for constraint in review_rejection_unique_constraints
    )
    source_document_object_checks = [
        constraint
        for constraint in source_document_objects.constraints
        if isinstance(constraint, CheckConstraint)
    ]
    assert any(
        constraint.name == "ck_source_document_objects_content_length_positive"
        for constraint in source_document_object_checks
    )
    review_decision_checks = [
        constraint
        for constraint in source_document_review_decisions.constraints
        if isinstance(constraint, CheckConstraint)
    ]
    assert any(
        constraint.name == "ck_source_document_review_decisions_decision_type_confirm"
        for constraint in review_decision_checks
    )


def test_critical_indexes_exist() -> None:
    memberships = Base.metadata.tables["company_memberships"]
    source_documents = Base.metadata.tables["source_documents"]
    source_document_objects = Base.metadata.tables["source_document_objects"]
    source_document_extractions = Base.metadata.tables["source_document_extractions"]
    source_document_review_corrections = Base.metadata.tables["source_document_review_corrections"]
    source_document_review_decisions = Base.metadata.tables["source_document_review_decisions"]
    source_document_review_rejections = Base.metadata.tables["source_document_review_rejections"]

    index_names = {
        index.name
        for table in (
            memberships,
            source_documents,
            source_document_objects,
            source_document_extractions,
            source_document_review_corrections,
            source_document_review_decisions,
            source_document_review_rejections,
        )
        for index in table.indexes
        if isinstance(index, Index)
    }

    assert "ix_company_memberships_company_id" in index_names
    assert "ix_company_memberships_user_id" in index_names
    assert "ix_source_documents_company_id" in index_names
    assert "ix_source_documents_uploaded_by_user_id" in index_names
    assert "ix_source_documents_company_received_at" in index_names
    assert "ix_source_documents_company_deleted_received_at" in index_names
    assert "ix_source_document_objects_company_id" in index_names
    assert "ix_source_document_objects_source_document_id" in index_names
    assert "ix_source_document_extractions_company_id" in index_names
    assert "ix_source_document_extractions_source_document_id" in index_names
    assert "ix_source_document_extractions_source_document_object_id" in index_names
    assert "ix_source_document_review_corrections_company_id" in index_names
    assert "ix_source_document_review_corrections_source_document_id" in index_names
    assert "ix_source_document_review_decisions_company_id" in index_names
    assert "ix_source_document_review_decisions_source_document_id" in index_names
    assert "ix_source_document_review_rejections_company_id" in index_names
    assert "ix_source_document_review_rejections_source_document_id" in index_names


def test_enum_values_match_task_scope() -> None:
    assert [status.value for status in CompanyStatus] == ["active", "inactive"]
    assert [role.value for role in MembershipRole] == ["owner", "admin"]
    assert [status.value for status in MembershipStatus] == ["active", "inactive"]
    assert [channel.value for channel in SourceChannel] == ["manual_upload", "whatsapp"]
    assert [hint.value for hint in EvidenceTypeHint] == [
        "invoice",
        "ticket",
        "bank_statement",
        "receipt",
        "unknown",
    ]
    assert [status.value for status in ProcessingStatus] == [
        "uploaded",
        "stored",
        "processing",
        "processed",
        "review_recommended",
        "review_required",
        "failed",
        "rejected",
    ]
    assert [status.value for status in StorageStatus] == [
        "not_stored",
        "pending",
        "stored",
        "failed",
    ]
    assert [status.value for status in ExtractionStatus] == [
        "succeeded",
        "partial",
        "failed",
    ]
