import importlib.util
from pathlib import Path

from alembic.config import Config

from controlpyme_api.database.base import Base
from migrations import env


def test_alembic_config_uses_migrations_directory() -> None:
    config = Config("alembic.ini")

    assert config.get_main_option("script_location") == "migrations"


def test_alembic_env_exposes_model_metadata() -> None:
    assert env.target_metadata is Base.metadata
    assert "source_documents" in env.target_metadata.tables


def test_initial_migration_centralized_postgres_enums_do_not_auto_create_types() -> None:
    migration_path = (
        Path(__file__).parents[1]
        / "migrations"
        / "versions"
        / "20260622_001_initial_persistence_baseline.py"
    )
    spec = importlib.util.spec_from_file_location("initial_persistence_baseline", migration_path)
    assert spec is not None
    assert spec.loader is not None
    initial_migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(initial_migration)

    enum_names = [
        "company_status",
        "membership_role",
        "membership_status",
        "source_channel",
        "evidence_type_hint",
        "processing_status",
        "storage_status",
    ]

    for enum_name in enum_names:
        enum_type = getattr(initial_migration, enum_name)
        assert enum_type.create_type is False


def test_source_document_extractions_migration_enum_does_not_auto_create_type() -> None:
    migration_path = (
        Path(__file__).parents[1]
        / "migrations"
        / "versions"
        / "20260630_007_add_source_document_extractions.py"
    )
    spec = importlib.util.spec_from_file_location(
        "add_source_document_extractions",
        migration_path,
    )
    assert spec is not None
    assert spec.loader is not None
    extraction_migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(extraction_migration)

    assert extraction_migration.extraction_status_enum.create_type is False
