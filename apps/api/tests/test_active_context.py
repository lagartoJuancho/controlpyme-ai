import pytest

from controlpyme_api.config.settings import Settings
from controlpyme_api.services.active_context import (
    ActiveContextUnavailableError,
    resolve_active_context,
)


class UnusedSession:
    pass


def test_resolve_active_context_fails_when_dev_bootstrap_is_disabled() -> None:
    settings = Settings(
        DATABASE_URL="postgresql+psycopg://user:pass@localhost:5432/db",
        ENVIRONMENT="production",
        DEV_BOOTSTRAP_ENABLED=False,
    )

    with pytest.raises(ActiveContextUnavailableError, match="active_context_not_available"):
        resolve_active_context(session=UnusedSession(), settings=settings)  # type: ignore[arg-type]
