from collections.abc import Generator
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from controlpyme_api.api import source_documents as source_documents_api
from controlpyme_api.api.dependencies import get_db
from controlpyme_api.main import create_app
from controlpyme_api.models.company import Company
from controlpyme_api.models.company_membership import CompanyMembership
from controlpyme_api.models.enums import (
    CompanyStatus,
    MembershipRole,
    MembershipStatus,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.models.user import User
from controlpyme_api.services.active_context import ActiveContext, ActiveContextUnavailableError

MAX_MANUAL_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024


class FakeSession:
    def __init__(self) -> None:
        self.added: list[object] = []
        self.committed = False

    def add(self, instance: object) -> None:
        self.added.append(instance)

    def commit(self) -> None:
        self.committed = True

    def refresh(self, instance: object) -> None:
        if isinstance(instance, SourceDocument) and instance.id is None:
            instance.id = uuid4()

    def close(self) -> None:
        pass


def build_active_context() -> ActiveContext:
    user = User(
        clerk_user_id="local_dev_user",
        email="local@example.local",
        display_name="Local Dev User",
    )
    user.id = uuid4()
    company = Company(name="ControlPyme Local Company", status=CompanyStatus.ACTIVE)
    company.id = uuid4()
    membership = CompanyMembership(
        user_id=user.id,
        company_id=company.id,
        role=MembershipRole.OWNER,
        status=MembershipStatus.ACTIVE,
    )
    membership.id = uuid4()
    return ActiveContext(user=user, company=company, membership=membership)


def build_client(
    monkeypatch,
    fake_session: FakeSession,
    active_context: ActiveContext | None = None,
) -> TestClient:
    app = create_app()

    def override_get_db() -> Generator[FakeSession]:
        yield fake_session

    app.dependency_overrides[get_db] = override_get_db
    if active_context is not None:
        monkeypatch.setattr(
            source_documents_api,
            "resolve_active_context",
            lambda session: active_context,
        )
    return TestClient(app)


def valid_payload() -> dict[str, object]:
    return {
        "original_filename": "factura-a.pdf",
        "content_type": "application/pdf",
        "file_size_bytes": 12345,
        "evidence_type_hint": "invoice",
    }


def assert_manual_upload_validation_error(
    response,
    field: str,
    code: str,
) -> None:
    assert response.status_code == 422
    body = response.json()
    assert body["detail"]["code"] == "manual_upload_validation_failed"
    assert {
        "field": field,
        "code": code,
    }.items() <= body["detail"]["errors"][0].items()


def test_manual_upload_endpoint_persists_server_scoped_source_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post("/source-documents/manual-upload", json=valid_payload())

    assert response.status_code == 201
    body = response.json()
    assert UUID(body["company_id"]) == active_context.company.id
    assert UUID(body["uploaded_by_user_id"]) == active_context.user.id
    assert body["source_channel"] == SourceChannel.MANUAL_UPLOAD
    assert body["processing_status"] == ProcessingStatus.UPLOADED
    assert body["storage_status"] == StorageStatus.NOT_STORED
    assert body["original_filename"] == "factura-a.pdf"
    assert body["content_type"] == "application/pdf"
    assert body["file_size_bytes"] == 12345
    assert body["evidence_type_hint"] == "invoice"

    assert fake_session.committed is True
    assert len(fake_session.added) == 1
    source_document = fake_session.added[0]
    assert isinstance(source_document, SourceDocument)
    assert source_document.company_id == active_context.company.id
    assert source_document.uploaded_by_user_id == active_context.user.id


@pytest.mark.parametrize(
    ("content_type", "filename"),
    [
        ("application/pdf", "factura-a.pdf"),
        ("image/jpeg", "ticket.jpg"),
        ("image/jpeg", "ticket.jpeg"),
        ("image/png", "receipt.png"),
        ("image/webp", "receipt.webp"),
        ("text/csv", "bank-statement.csv"),
    ],
)
def test_manual_upload_endpoint_accepts_supported_file_metadata(
    monkeypatch,
    content_type: str,
    filename: str,
) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {
        "original_filename": filename,
        "content_type": content_type.upper(),
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert response.status_code == 201
    body = response.json()
    assert body["original_filename"] == filename
    assert body["content_type"] == content_type
    assert fake_session.committed is True


def test_manual_upload_endpoint_does_not_require_client_company_or_user(monkeypatch) -> None:
    client = build_client(monkeypatch, FakeSession(), build_active_context())

    response = client.post("/source-documents/manual-upload", json=valid_payload())

    assert response.status_code == 201


def test_manual_upload_endpoint_rejects_client_company_and_user_fields(monkeypatch) -> None:
    client = build_client(monkeypatch, FakeSession(), build_active_context())
    payload = valid_payload() | {
        "company_id": str(uuid4()),
        "uploaded_by_user_id": str(uuid4()),
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert response.status_code == 422


def test_manual_upload_endpoint_rejects_invalid_evidence_type_hint(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {"evidence_type_hint": "storage_url"}

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="evidence_type_hint",
        code="invalid_evidence_type_hint",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_negative_file_size(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {"file_size_bytes": -1}

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="file_size_bytes",
        code="file_size_must_be_positive",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_zero_file_size(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {"file_size_bytes": 0}

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="file_size_bytes",
        code="file_size_must_be_positive",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_file_size_above_limit(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {
        "file_size_bytes": MAX_MANUAL_UPLOAD_FILE_SIZE_BYTES + 1,
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="file_size_bytes",
        code="file_size_exceeds_limit",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_blank_original_filename(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {"original_filename": "   "}

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="original_filename",
        code="blank_original_filename",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_blank_content_type(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {"content_type": "   "}

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="content_type",
        code="blank_content_type",
    )
    assert fake_session.added == []


@pytest.mark.parametrize(
    "content_type",
    ["application/octet-stream", "application/zip", "text/html"],
)
def test_manual_upload_endpoint_rejects_unsupported_content_type(
    monkeypatch,
    content_type: str,
) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {"content_type": content_type}

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="content_type",
        code="unsupported_content_type",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_text_plain(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {
        "original_filename": "notes.txt",
        "content_type": "text/plain",
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="original_filename",
        code="unsupported_file_extension",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_unsupported_file_extension(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = valid_payload() | {
        "original_filename": "factura-a.exe",
        "content_type": "application/pdf",
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="original_filename",
        code="unsupported_file_extension",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_missing_required_metadata(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())
    payload = {
        "content_type": "application/pdf",
        "file_size_bytes": 12345,
        "evidence_type_hint": "invoice",
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert_manual_upload_validation_error(
        response,
        field="original_filename",
        code="missing_required_metadata",
    )
    assert fake_session.added == []


def test_manual_upload_endpoint_returns_clear_error_without_active_context(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session)

    def unavailable_context(session) -> ActiveContext:
        raise ActiveContextUnavailableError("active_context_not_available")

    monkeypatch.setattr(source_documents_api, "resolve_active_context", unavailable_context)

    response = client.post("/source-documents/manual-upload", json=valid_payload())

    assert response.status_code == 409
    assert response.json() == {"detail": "active_context_not_available"}
    assert fake_session.added == []


def test_manual_upload_endpoint_rejects_out_of_scope_fields(monkeypatch) -> None:
    client = build_client(monkeypatch, FakeSession(), build_active_context())
    payload = valid_payload() | {
        "file_bytes": "abc123",
        "storage_url": "https://example.invalid/file.pdf",
        "ocr_output": "text",
        "ai_result": {},
        "financial_movement_id": str(uuid4()),
    }

    response = client.post("/source-documents/manual-upload", json=payload)

    assert response.status_code == 422
