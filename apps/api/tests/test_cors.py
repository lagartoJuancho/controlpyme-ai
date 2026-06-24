from fastapi.testclient import TestClient

from controlpyme_api.config.settings import Settings
from controlpyme_api.main import create_app


def build_settings(
    environment: str = "local",
    cors_allowed_origins: str = "",
) -> Settings:
    return Settings.model_validate(
        {
            "DATABASE_URL": "postgresql+psycopg://user:pass@localhost:5432/db",
            "ENVIRONMENT": environment,
            "CORS_ALLOWED_ORIGINS": cors_allowed_origins,
        }
    )


def build_client(settings: Settings | None = None) -> TestClient:
    return TestClient(create_app(settings=settings or build_settings()))


def test_cors_allows_local_delete_preflight() -> None:
    client = build_client()

    response = client.options(
        "/source-documents/00000000-0000-4000-8000-000000000001",
        headers={
            "Access-Control-Request-Headers": "content-type",
            "Access-Control-Request-Method": "DELETE",
            "Origin": "http://localhost:3000",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "DELETE" in response.headers["access-control-allow-methods"]
    assert "content-type" in response.headers["access-control-allow-headers"].lower()


def test_cors_allows_local_upload_post_preflight() -> None:
    client = build_client()

    response = client.options(
        "/source-documents/manual-upload/evidence",
        headers={
            "Access-Control-Request-Headers": "content-type",
            "Access-Control-Request-Method": "POST",
            "Origin": "http://localhost:3000",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "POST" in response.headers["access-control-allow-methods"]


def test_cors_allows_authorization_and_content_type_headers() -> None:
    client = build_client()

    response = client.options(
        "/source-documents/manual-upload/evidence",
        headers={
            "Access-Control-Request-Headers": "authorization,content-type",
            "Access-Control-Request-Method": "POST",
            "Origin": "http://127.0.0.1:3000",
        },
    )

    assert response.status_code == 200
    allowed_headers = response.headers["access-control-allow-headers"].lower()
    assert "authorization" in allowed_headers
    assert "content-type" in allowed_headers


def test_cors_allowed_origin_receives_allow_origin_on_normal_request() -> None:
    client = build_client()

    response = client.get("/docs", headers={"Origin": "http://localhost:3000"})

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_cors_disallowed_origin_does_not_receive_allow_origin() -> None:
    client = build_client(
        build_settings(
            environment="production",
            cors_allowed_origins="https://app.example.test",
        )
    )

    response = client.get("/docs", headers={"Origin": "http://localhost:3000"})

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_request_without_origin_still_works() -> None:
    client = build_client()

    response = client.get("/docs")

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers
