from controlpyme_api.config.settings import get_settings


def test_settings_reads_database_url(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")

    settings = get_settings()

    assert settings.database_url == "postgresql+psycopg://user:pass@localhost:5432/db"
    get_settings.cache_clear()
