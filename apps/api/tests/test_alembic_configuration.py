from alembic.config import Config

from controlpyme_api.database.base import Base
from migrations import env


def test_alembic_config_uses_migrations_directory() -> None:
    config = Config("alembic.ini")

    assert config.get_main_option("script_location") == "migrations"


def test_alembic_env_exposes_model_metadata() -> None:
    assert env.target_metadata is Base.metadata
    assert "source_documents" in env.target_metadata.tables
