from collections.abc import Generator

from sqlalchemy.orm import Session

from controlpyme_api.config.settings import get_settings
from controlpyme_api.database.session import get_db_session
from controlpyme_api.storage.config import build_storage_config, create_storage_provider
from controlpyme_api.storage.provider import StorageProvider


def get_db() -> Generator[Session]:
    session = get_db_session()
    try:
        yield session
    finally:
        session.close()


def get_storage_provider() -> StorageProvider:
    return create_storage_provider(build_storage_config(get_settings()))
