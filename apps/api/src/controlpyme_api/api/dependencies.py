from collections.abc import Generator

from fastapi import Request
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


def get_storage_provider(request: Request) -> StorageProvider:
    storage_provider = getattr(request.app.state, "storage_provider", None)
    if storage_provider is None:
        # Memory storage is process-local for local/dev/test;
        # remote storage will provide durability.
        storage_provider = create_storage_provider(build_storage_config(get_settings()))
        request.app.state.storage_provider = storage_provider
    return storage_provider
