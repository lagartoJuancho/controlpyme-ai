from controlpyme_api.config.settings import get_settings, parse_cors_allowed_origins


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


def test_parse_cors_allowed_origins_handles_empty_and_comma_separated_values() -> None:
    assert parse_cors_allowed_origins("") == []
    assert parse_cors_allowed_origins("   ") == []
    assert parse_cors_allowed_origins("http://localhost:3000,http://127.0.0.1:3000") == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    assert parse_cors_allowed_origins(" http://localhost:3000 , http://127.0.0.1:3000 ") == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


def test_settings_reads_configured_cors_allowed_origins(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv(
        "CORS_ALLOWED_ORIGINS",
        "https://app.example.test, https://admin.example.test",
    )

    settings = get_settings()

    assert settings.cors_allowed_origin_list == [
        "https://app.example.test",
        "https://admin.example.test",
    ]
    get_settings.cache_clear()


def test_settings_defaults_local_cors_origins_for_local_and_development(monkeypatch) -> None:
    for environment in ["local", "development"]:
        get_settings.cache_clear()
        monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")
        monkeypatch.setenv("ENVIRONMENT", environment)
        monkeypatch.delenv("CORS_ALLOWED_ORIGINS", raising=False)

        settings = get_settings()

        assert settings.cors_allowed_origin_list == [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    get_settings.cache_clear()


def test_settings_does_not_default_cors_origins_for_non_local_environments(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("CORS_ALLOWED_ORIGINS", raising=False)

    settings = get_settings()

    assert settings.cors_allowed_origin_list == []
    get_settings.cache_clear()
