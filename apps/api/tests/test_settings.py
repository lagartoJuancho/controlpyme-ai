from controlpyme_api.config.settings import get_settings


def test_settings_reads_database_url(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")

    settings = get_settings()

    assert settings.database_url == "postgresql+psycopg://user:pass@localhost:5432/db"
    get_settings.cache_clear()


def test_settings_reads_dev_bootstrap_values(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")
    monkeypatch.setenv("ENVIRONMENT", "local")
    monkeypatch.setenv("DEV_BOOTSTRAP_ENABLED", "true")
    monkeypatch.setenv("DEV_BOOTSTRAP_CLERK_USER_ID", "dev_user")
    monkeypatch.setenv("DEV_BOOTSTRAP_USER_EMAIL", "dev@example.local")
    monkeypatch.setenv("DEV_BOOTSTRAP_COMPANY_NAME", "Dev Company")

    settings = get_settings()

    assert settings.environment == "local"
    assert settings.dev_bootstrap_enabled is True
    assert settings.dev_bootstrap_clerk_user_id == "dev_user"
    assert settings.dev_bootstrap_user_email == "dev@example.local"
    assert settings.dev_bootstrap_company_name == "Dev Company"
    get_settings.cache_clear()
