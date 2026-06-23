from collections.abc import Generator
from datetime import UTC, datetime, timedelta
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
    EvidenceTypeHint,
    MembershipRole,
    MembershipStatus,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.models.user import User
from controlpyme_api.services.active_context import ActiveContext, ActiveContextUnavailableError
from controlpyme_api.services.source_documents import (
    DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
    MAX_SOURCE_DOCUMENT_HISTORY_LIMIT,
    filter_source_document_history_items,
)

MAX_MANUAL_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024


class FakeSession:
    def __init__(self) -> None:
        self.added: list[object] = []
        self.committed = False
        self.source_documents: list[SourceDocument] = []
        self.active_company_id: UUID | None = None

    def add(self, instance: object) -> None:
        self.added.append(instance)

    def commit(self) -> None:
        self.committed = True

    def refresh(self, instance: object) -> None:
        if isinstance(instance, SourceDocument) and instance.id is None:
            instance.id = uuid4()

    def scalars(self, statement):
        limit_clause = getattr(statement, "_limit_clause", None)
        limit = getattr(limit_clause, "value", DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT)
        if self.active_company_id is None:
            return FakeScalarResult([])
        return FakeScalarResult(
            filter_source_document_history_items(
                source_documents=self.source_documents,
                company_id=self.active_company_id,
                limit=limit,
            )
        )

    def close(self) -> None:
        pass


class FakeScalarResult:
    def __init__(self, items: list[SourceDocument]) -> None:
        self.items = items

    def __iter__(self):
        return iter(self.items)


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
        fake_session.active_company_id = active_context.company.id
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


def build_source_document(
    *,
    company_id: UUID,
    uploaded_by_user_id: UUID,
    original_filename: str,
    received_at: datetime,
    document_id: UUID | None = None,
) -> SourceDocument:
    source_document = SourceDocument(
        company_id=company_id,
        uploaded_by_user_id=uploaded_by_user_id,
        source_channel=SourceChannel.MANUAL_UPLOAD,
        original_filename=original_filename,
        content_type="application/pdf",
        file_size_bytes=12345,
        evidence_type_hint=EvidenceTypeHint.INVOICE,
        processing_status=ProcessingStatus.UPLOADED,
        storage_status=StorageStatus.NOT_STORED,
        received_at=received_at,
    )
    source_document.id = document_id or uuid4()
    return source_document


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


def test_manual_upload_history_returns_empty_items(monkeypatch) -> None:
    client = build_client(monkeypatch, FakeSession(), build_active_context())

    response = client.get("/source-documents/manual-upload/history")

    assert response.status_code == 200
    assert response.json() == {"items": []}


def test_manual_upload_history_lists_only_active_company_documents(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    other_company_id = uuid4()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename="active-company.pdf",
            received_at=now,
        ),
        build_source_document(
            company_id=other_company_id,
            uploaded_by_user_id=active_context.user.id,
            original_filename="other-company.pdf",
            received_at=now + timedelta(minutes=1),
        ),
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/manual-upload/history")

    assert response.status_code == 200
    items = response.json()["items"]
    assert [item["original_filename"] for item in items] == ["active-company.pdf"]


def test_manual_upload_history_orders_by_received_at_and_id_desc(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    same_received_at = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    older_received_at = same_received_at - timedelta(minutes=5)
    lower_id = UUID("00000000-0000-4000-8000-000000000001")
    higher_id = UUID("00000000-0000-4000-8000-000000000002")
    fake_session.source_documents = [
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename="older.pdf",
            received_at=older_received_at,
        ),
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename="same-time-lower-id.pdf",
            received_at=same_received_at,
            document_id=lower_id,
        ),
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename="same-time-higher-id.pdf",
            received_at=same_received_at,
            document_id=higher_id,
        ),
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/manual-upload/history")

    assert response.status_code == 200
    assert [item["original_filename"] for item in response.json()["items"]] == [
        "same-time-higher-id.pdf",
        "same-time-lower-id.pdf",
        "older.pdf",
    ]


def test_manual_upload_history_uses_default_limit(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename=f"document-{index}.pdf",
            received_at=now + timedelta(minutes=index),
        )
        for index in range(DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT + 1)
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/manual-upload/history")

    assert response.status_code == 200
    assert len(response.json()["items"]) == DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT


def test_manual_upload_history_respects_explicit_limit(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename=f"document-{index}.pdf",
            received_at=now + timedelta(minutes=index),
        )
        for index in range(5)
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/manual-upload/history?limit=2")

    assert response.status_code == 200
    assert len(response.json()["items"]) == 2


def test_manual_upload_history_caps_limit(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename=f"document-{index}.pdf",
            received_at=now + timedelta(minutes=index),
        )
        for index in range(MAX_SOURCE_DOCUMENT_HISTORY_LIMIT + 1)
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/manual-upload/history?limit=99")

    assert response.status_code == 200
    assert len(response.json()["items"]) == MAX_SOURCE_DOCUMENT_HISTORY_LIMIT


def test_manual_upload_history_response_shape_excludes_out_of_scope_fields(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    fake_session.source_documents = [
        build_source_document(
            company_id=active_context.company.id,
            uploaded_by_user_id=active_context.user.id,
            original_filename="factura-a.pdf",
            received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
        )
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/manual-upload/history")

    assert response.status_code == 200
    item = response.json()["items"][0]
    assert set(item) == {
        "id",
        "source_channel",
        "original_filename",
        "content_type",
        "file_size_bytes",
        "evidence_type_hint",
        "processing_status",
        "storage_status",
        "received_at",
        "uploaded_by_user_id",
    }
    assert "company_id" not in item
    assert "storage_url" not in item
    assert "object_key" not in item
    assert "file_bytes" not in item
    assert "ocr_output" not in item
    assert "ai_result" not in item
    assert "review_status" not in item
    assert "financial_movement_id" not in item
    assert "document_type" not in item


def test_manual_upload_history_returns_clear_error_without_active_context(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session)

    def unavailable_context(session) -> ActiveContext:
        raise ActiveContextUnavailableError("active_context_not_available")

    monkeypatch.setattr(source_documents_api, "resolve_active_context", unavailable_context)

    response = client.get("/source-documents/manual-upload/history")

    assert response.status_code == 409
    assert response.json() == {"detail": "active_context_not_available"}
