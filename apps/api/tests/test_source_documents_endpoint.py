from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from controlpyme_api.api import source_documents as source_documents_api
from controlpyme_api.api.dependencies import get_db, get_storage_provider
from controlpyme_api.main import create_app
from controlpyme_api.models.company import Company
from controlpyme_api.models.company_membership import CompanyMembership
from controlpyme_api.models.enums import (
    CompanyStatus,
    EvidenceTypeHint,
    ExtractionStatus,
    MembershipRole,
    MembershipStatus,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)
from controlpyme_api.models.source_document import SourceDocument
from controlpyme_api.models.source_document_extraction import SourceDocumentExtraction
from controlpyme_api.models.source_document_object import SourceDocumentObject
from controlpyme_api.models.source_document_review_correction import SourceDocumentReviewCorrection
from controlpyme_api.models.source_document_review_decision import SourceDocumentReviewDecision
from controlpyme_api.models.source_document_review_rejection import SourceDocumentReviewRejection
from controlpyme_api.models.user import User
from controlpyme_api.services.active_context import ActiveContext, ActiveContextUnavailableError
from controlpyme_api.services.source_documents import (
    DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT,
    MAX_SOURCE_DOCUMENT_HISTORY_LIMIT,
    filter_source_document_history_items,
    filter_source_document_review_queue_items,
)
from controlpyme_api.storage.in_memory import InMemoryStorageProvider
from controlpyme_api.storage.provider import (
    ControlledAccessReference,
    PutObjectRequest,
    StorageObjectReference,
    StoredObject,
)

MAX_MANUAL_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024


class FakeSession:
    def __init__(self) -> None:
        self.added: list[object] = []
        self.committed = False
        self.source_documents: list[SourceDocument] = []
        self.source_document_objects: list[SourceDocumentObject] = []
        self.source_document_extractions: list[SourceDocumentExtraction] = []
        self.source_document_review_corrections: list[SourceDocumentReviewCorrection] = []
        self.source_document_review_decisions: list[SourceDocumentReviewDecision] = []
        self.source_document_review_rejections: list[SourceDocumentReviewRejection] = []
        self.active_company_id: UUID | None = None
        self.source_document_for_update_seen = False

    def add(self, instance: object) -> None:
        self.added.append(instance)
        if isinstance(instance, SourceDocumentObject):
            self.source_document_objects.append(instance)
        if isinstance(instance, SourceDocumentExtraction):
            self.source_document_extractions.append(instance)
        if isinstance(instance, SourceDocumentReviewCorrection):
            self.source_document_review_corrections.append(instance)
        if isinstance(instance, SourceDocumentReviewDecision):
            self.source_document_review_decisions.append(instance)
        if isinstance(instance, SourceDocumentReviewRejection):
            self.source_document_review_rejections.append(instance)

    def commit(self) -> None:
        self.committed = True

    def rollback(self) -> None:
        pass

    def refresh(self, instance: object) -> None:
        if isinstance(instance, SourceDocument) and instance.id is None:
            instance.id = uuid4()
        if isinstance(instance, SourceDocumentObject) and instance.id is None:
            instance.id = uuid4()
        if isinstance(instance, SourceDocumentExtraction) and instance.id is None:
            instance.id = uuid4()
        if isinstance(instance, SourceDocumentReviewCorrection) and instance.id is None:
            instance.id = uuid4()
        if isinstance(instance, SourceDocumentReviewDecision) and instance.id is None:
            instance.id = uuid4()
        if isinstance(instance, SourceDocumentReviewRejection) and instance.id is None:
            instance.id = uuid4()

    def flush(self) -> None:
        for instance in self.added:
            if isinstance(instance, SourceDocument) and instance.id is None:
                instance.id = uuid4()
            if isinstance(instance, SourceDocumentObject) and instance.id is None:
                instance.id = uuid4()
            if isinstance(instance, SourceDocumentExtraction) and instance.id is None:
                instance.id = uuid4()
            if isinstance(instance, SourceDocumentReviewCorrection) and instance.id is None:
                instance.id = uuid4()
            if isinstance(instance, SourceDocumentReviewDecision) and instance.id is None:
                instance.id = uuid4()
            if isinstance(instance, SourceDocumentReviewRejection) and instance.id is None:
                instance.id = uuid4()

    def scalars(self, statement):
        limit_clause = getattr(statement, "_limit_clause", None)
        limit = getattr(limit_clause, "value", DEFAULT_SOURCE_DOCUMENT_HISTORY_LIMIT)
        if self.active_company_id is None:
            return FakeScalarResult([])
        if statement.get_execution_options().get("controlpyme_list") == "review_queue":
            return FakeScalarResult(
                filter_source_document_review_queue_items(
                    source_documents=self.source_documents,
                    company_id=self.active_company_id,
                    limit=limit,
                    processing_status=statement.get_execution_options().get("processing_status"),
                )
            )
        return FakeScalarResult(
            filter_source_document_history_items(
                source_documents=self.source_documents,
                company_id=self.active_company_id,
                limit=limit,
            )
        )

    def execute(self, statement):
        statement_params = statement.compile().params
        if statement.column_descriptions[0].get("entity") is SourceDocumentReviewCorrection:
            matching_review_corrections = [
                review_correction
                for review_correction in self.source_document_review_corrections
                if review_correction.company_id == self.active_company_id
                and review_correction.source_document_id in statement_params.values()
            ]
            latest_review_correction = max(
                matching_review_corrections,
                key=lambda review_correction: review_correction.correction_version,
                default=None,
            )
            return FakeExecuteResult(latest_review_correction)
        if statement.column_descriptions[0].get("entity") is SourceDocumentReviewDecision:
            matching_review_decision = next(
                (
                    review_decision
                    for review_decision in self.source_document_review_decisions
                    if review_decision.company_id == self.active_company_id
                    and review_decision.source_document_id in statement_params.values()
                    and review_decision.decision_type in statement_params.values()
                ),
                None,
            )
            return FakeExecuteResult(matching_review_decision)
        if statement.column_descriptions[0].get("entity") is SourceDocumentReviewRejection:
            matching_review_rejection = next(
                (
                    review_rejection
                    for review_rejection in self.source_document_review_rejections
                    if review_rejection.company_id == self.active_company_id
                    and review_rejection.source_document_id in statement_params.values()
                ),
                None,
            )
            return FakeExecuteResult(matching_review_rejection)
        if statement.column_descriptions[0].get("entity") is SourceDocumentExtraction:
            matching_extractions = [
                extraction
                for extraction in self.source_document_extractions
                if extraction.company_id == self.active_company_id
                and extraction.source_document_id in statement_params.values()
            ]
            latest_extraction = max(
                matching_extractions,
                key=lambda extraction: (extraction.extraction_version, str(extraction.id)),
                default=None,
            )
            return FakeExecuteResult(latest_extraction)
        if statement.column_descriptions[0].get("entity") is SourceDocument:
            self.source_document_for_update_seen = (
                self.source_document_for_update_seen
                or getattr(statement, "_for_update_arg", None) is not None
            )
        matching_source_document = next(
            (
                source_document
                for source_document in self.source_documents
                if source_document.company_id == self.active_company_id
                and source_document.id in statement_params.values()
            ),
            None,
        )
        return FakeExecuteResult(matching_source_document)

    def get(self, model, instance_id: UUID):
        if model is SourceDocument:
            return next(
                (
                    source_document
                    for source_document in self.source_documents
                    if source_document.id == instance_id
                ),
                None,
            )
        if model is SourceDocumentObject:
            return next(
                (
                    source_document_object
                    for source_document_object in self.source_document_objects
                    if source_document_object.id == instance_id
                ),
                None,
            )
        return None

    def close(self) -> None:
        pass


class FakeScalarResult:
    def __init__(self, items: list[SourceDocument]) -> None:
        self.items = items

    def __iter__(self):
        return iter(self.items)


class FakeExecuteResult:
    def __init__(
        self,
        item: SourceDocument
        | SourceDocumentExtraction
        | SourceDocumentReviewCorrection
        | SourceDocumentReviewDecision
        | SourceDocumentReviewRejection
        | None,
    ) -> None:
        self.item = item

    def scalar_one_or_none(
        self,
    ) -> (
        SourceDocument
        | SourceDocumentExtraction
        | SourceDocumentReviewCorrection
        | SourceDocumentReviewDecision
        | SourceDocumentReviewRejection
        | None
    ):
        return self.item


class ConfirmReviewIntegrityErrorSession(FakeSession):
    def __init__(self, existing_review_decision: SourceDocumentReviewDecision) -> None:
        super().__init__()
        self.existing_review_decision = existing_review_decision
        self.rollback_called = False

    def commit(self) -> None:
        self.source_document_review_decisions = [self.existing_review_decision]
        for source_document in self.source_documents:
            if source_document.id == self.existing_review_decision.source_document_id:
                source_document.processing_status = ProcessingStatus.PROCESSED
        raise IntegrityError(
            "duplicate source document review decision",
            params=None,
            orig=Exception("unique_violation"),
        )

    def rollback(self) -> None:
        self.rollback_called = True


class RejectReviewIntegrityErrorSession(FakeSession):
    def __init__(self, existing_review_rejection: SourceDocumentReviewRejection) -> None:
        super().__init__()
        self.existing_review_rejection = existing_review_rejection
        self.rollback_called = False

    def commit(self) -> None:
        self.source_document_review_rejections = [self.existing_review_rejection]
        for source_document in self.source_documents:
            if source_document.id == self.existing_review_rejection.source_document_id:
                source_document.processing_status = ProcessingStatus.REJECTED
        raise IntegrityError(
            "duplicate source document review rejection",
            params=None,
            orig=Exception("unique_violation"),
        )

    def rollback(self) -> None:
        self.rollback_called = True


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
    storage_provider=None,
    app_storage_provider=None,
    storage_access_url_ttl_seconds: int = 300,
) -> TestClient:
    app = create_app()
    if app_storage_provider is not None:
        app.state.storage_provider = app_storage_provider

    def override_get_db() -> Generator[FakeSession]:
        yield fake_session

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(
        source_documents_api,
        "get_settings",
        lambda: type(
            "SettingsStub",
            (),
            {"storage_access_url_ttl_seconds": storage_access_url_ttl_seconds},
        )(),
    )
    if storage_provider is not None:
        app.dependency_overrides[get_storage_provider] = lambda: storage_provider
    if active_context is not None:
        fake_session.active_company_id = active_context.company.id
        monkeypatch.setattr(
            source_documents_api,
            "resolve_active_context",
            lambda session: active_context,
        )
    return TestClient(app)


class RecordingStorageProvider:
    def __init__(self) -> None:
        self.put_requests: list[PutObjectRequest] = []
        self.access_requests: list[tuple[StorageObjectReference, int]] = []

    def put_object(self, request: PutObjectRequest) -> StoredObject:
        self.put_requests.append(request)
        return StoredObject(
            reference=StorageObjectReference(
                provider="memory",
                bucket="controlpyme-local-evidence",
                key=request.key,
            ),
            content_type=request.content_type,
            content_length=request.content_length,
            checksum="checksum",
            etag="etag",
            created_at=datetime.now(UTC),
            metadata=dict(request.metadata),
        )

    def create_access_reference(
        self,
        reference: StorageObjectReference,
        expires_in_seconds: int,
    ) -> ControlledAccessReference:
        self.access_requests.append((reference, expires_in_seconds))
        return ControlledAccessReference(
            reference=reference,
            access_url=f"memory://{reference.bucket}/{reference.key}",
            method="GET",
            expires_at=datetime(2026, 6, 23, 6, 15, tzinfo=UTC),
        )


class FailingStorageProvider:
    def put_object(self, request: PutObjectRequest) -> StoredObject:
        raise RuntimeError("provider internal failure")


class FailingAccessStorageProvider(RecordingStorageProvider):
    def create_access_reference(
        self,
        reference: StorageObjectReference,
        expires_in_seconds: int,
    ) -> ControlledAccessReference:
        raise RuntimeError("provider internal failure")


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
    source_document.objects = []
    return source_document


def build_source_document_object(
    *,
    source_document: SourceDocument,
    object_role: str = "original",
) -> SourceDocumentObject:
    source_document_object = SourceDocumentObject(
        source_document_id=source_document.id,
        company_id=source_document.company_id,
        storage_provider="memory",
        storage_bucket="controlpyme-local-evidence",
        storage_key=f"companies/{source_document.company_id}/source-documents/{source_document.id}/original/object.pdf",
        content_type=source_document.content_type,
        content_length_bytes=source_document.file_size_bytes,
        checksum="sha256:example",
        etag="etag",
        object_role=object_role,
        stored_at=source_document.received_at + timedelta(seconds=1),
    )
    source_document_object.id = uuid4()
    return source_document_object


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


def test_manual_upload_evidence_endpoint_stores_file_outside_database(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    storage_provider = RecordingStorageProvider()
    client = build_client(monkeypatch, fake_session, active_context, storage_provider)

    response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
        },
        files={"file": ("factura-a.pdf", b"pdf bytes", "application/pdf")},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["storage_status"] == StorageStatus.STORED
    assert body["processing_status"] == ProcessingStatus.STORED
    assert len(storage_provider.put_requests) == 1
    assert storage_provider.put_requests[0].content == b"pdf bytes"
    assert len(fake_session.source_document_objects) == 1
    source_document_object = fake_session.source_document_objects[0]
    assert source_document_object.storage_provider == "memory"
    assert source_document_object.storage_bucket == "controlpyme-local-evidence"
    assert source_document_object.content_type == "application/pdf"
    assert source_document_object.content_length_bytes == 9
    assert source_document_object.checksum == "checksum"
    assert source_document_object.etag == "etag"
    assert source_document_object.object_role == "original"
    assert not hasattr(source_document_object, "content")


def test_manual_upload_evidence_can_create_secure_access_in_same_app_runtime(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    app_storage_provider = InMemoryStorageProvider()
    client = build_client(
        monkeypatch,
        fake_session,
        active_context,
        app_storage_provider=app_storage_provider,
    )

    upload_response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
        },
        files={"file": ("factura-a.pdf", b"pdf bytes", "application/pdf")},
    )

    assert upload_response.status_code == 201
    source_document = next(item for item in fake_session.added if isinstance(item, SourceDocument))
    fake_session.source_documents = [source_document]
    source_document_object = fake_session.source_document_objects[0]
    if source_document_object.id is None:
        source_document_object.id = uuid4()
    assert app_storage_provider.object_exists(
        StorageObjectReference(
            provider=source_document_object.storage_provider,
            bucket=source_document_object.storage_bucket,
            key=source_document_object.storage_key,
        )
    )

    detail_response = client.get(f"/source-documents/{source_document.id}/detail")
    access_response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert detail_response.status_code == 200
    assert access_response.status_code == 200, access_response.json()
    body = access_response.json()
    assert body["available"] is True
    assert body["accessType"] == "temporary_reference"
    assert body["method"] == "GET"
    assert body["url"] == f"memory://controlled-evidence-access/{source_document_object.id}"
    assert body["expiresInSeconds"] == 300
    assert set(body) == {
        "available",
        "accessType",
        "method",
        "url",
        "expiresAt",
        "expiresInSeconds",
    }
    serialized_body = str(body)
    assert "storage_key" not in serialized_body
    assert "storageKey" not in serialized_body
    assert "storage_bucket" not in serialized_body
    assert "storageBucket" not in serialized_body
    assert "storage_provider" not in serialized_body
    assert "storageProvider" not in serialized_body
    assert "controlpyme-local-evidence" not in serialized_body
    assert source_document_object.storage_key not in serialized_body
    assert "etag" not in serialized_body.lower()
    assert "bytes" not in serialized_body.lower()


def test_manual_upload_evidence_object_key_is_opaque(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    active_context.company.name = "Acme SRL"
    active_context.user.email = "juan@example.com"
    storage_provider = RecordingStorageProvider()
    client = build_client(monkeypatch, fake_session, active_context, storage_provider)

    response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
        },
        files={"file": ("factura-a.pdf", b"pdf bytes", "application/pdf")},
    )

    assert response.status_code == 201
    storage_key = storage_provider.put_requests[0].key
    source_document = next(item for item in fake_session.added if isinstance(item, SourceDocument))
    assert storage_key.startswith(
        f"companies/{active_context.company.id}/source-documents/{source_document.id}/original/"
    )
    assert storage_key.endswith(".pdf")
    assert "Acme SRL" not in storage_key
    assert "juan@example.com" not in storage_key
    assert "factura-a.pdf" not in storage_key


def test_manual_upload_evidence_storage_failure_persists_failed_source_document(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    client = build_client(monkeypatch, fake_session, active_context, FailingStorageProvider())

    response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
        },
        files={"file": ("factura-a.pdf", b"pdf bytes", "application/pdf")},
    )

    assert response.status_code == 502
    body = response.json()
    assert body["detail"]["code"] == "storage_write_failed"
    assert UUID(body["detail"]["source_document_id"])
    source_document = next(item for item in fake_session.added if isinstance(item, SourceDocument))
    assert source_document.storage_status == StorageStatus.FAILED
    assert source_document.processing_status == ProcessingStatus.UPLOADED
    assert fake_session.committed is True
    assert fake_session.source_document_objects == []


def test_manual_upload_evidence_endpoint_rejects_client_company_id(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    storage_provider = RecordingStorageProvider()
    client = build_client(monkeypatch, fake_session, active_context, storage_provider)

    response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
            "company_id": str(uuid4()),
        },
        files={"file": ("factura-a.pdf", b"pdf bytes", "application/pdf")},
    )

    assert_manual_upload_validation_error(
        response,
        field="company_id",
        code="missing_required_metadata",
    )
    assert fake_session.added == []


def test_manual_upload_evidence_validation_rules_still_apply(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.exe",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
        },
        files={"file": ("factura-a.exe", b"pdf bytes", "application/pdf")},
    )

    assert_manual_upload_validation_error(
        response,
        field="original_filename",
        code="unsupported_file_extension",
    )
    assert fake_session.added == []


def test_manual_upload_evidence_response_excludes_storage_and_processing_internals(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        "/source-documents/manual-upload/evidence",
        data={
            "original_filename": "factura-a.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": "9",
            "evidence_type_hint": "invoice",
        },
        files={"file": ("factura-a.pdf", b"pdf bytes", "application/pdf")},
    )

    assert response.status_code == 201
    body = response.json()
    assert "file_bytes" not in body
    assert "storage_url" not in body
    assert "preview_url" not in body
    assert "signed_url" not in body
    assert "storage_key" not in body
    assert "ocr_output" not in body
    assert "ai_result" not in body
    assert "financial_movement_id" not in body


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


def test_manual_upload_history_excludes_soft_deleted_documents(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    active_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="active-company.pdf",
        received_at=now,
    )
    deleted_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="deleted-company.pdf",
        received_at=now + timedelta(minutes=1),
    )
    deleted_document.deleted_at = now + timedelta(minutes=2)
    deleted_document.deleted_by_user_id = active_context.user.id
    deleted_document.deletion_reason = "Duplicated upload"
    fake_session.source_documents = [active_document, deleted_document]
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


def build_review_queue_document(
    active_context: ActiveContext,
    *,
    original_filename: str,
    processing_status: ProcessingStatus,
    received_at: datetime,
    document_id: UUID | None = None,
    company_id: UUID | None = None,
) -> SourceDocument:
    source_document = build_source_document(
        company_id=company_id or active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename=original_filename,
        received_at=received_at,
        document_id=document_id,
    )
    source_document.processing_status = processing_status
    source_document.storage_status = StorageStatus.STORED
    return source_document


def test_review_queue_lists_review_required_and_recommended_documents(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_review_queue_document(
            active_context,
            original_filename="required.pdf",
            processing_status=ProcessingStatus.REVIEW_REQUIRED,
            received_at=now,
        ),
        build_review_queue_document(
            active_context,
            original_filename="recommended.pdf",
            processing_status=ProcessingStatus.REVIEW_RECOMMENDED,
            received_at=now + timedelta(minutes=1),
        ),
        build_review_queue_document(
            active_context,
            original_filename="stored.pdf",
            processing_status=ProcessingStatus.STORED,
            received_at=now + timedelta(minutes=2),
        ),
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/review-queue")

    assert response.status_code == 200
    assert [item["original_filename"] for item in response.json()["items"]] == [
        "recommended.pdf",
        "required.pdf",
    ]


@pytest.mark.parametrize(
    ("status_filter", "expected_filename"),
    [
        ("review_required", "required.pdf"),
        ("review_recommended", "recommended.pdf"),
    ],
)
def test_review_queue_filters_by_status(
    monkeypatch,
    status_filter: str,
    expected_filename: str,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_review_queue_document(
            active_context,
            original_filename="required.pdf",
            processing_status=ProcessingStatus.REVIEW_REQUIRED,
            received_at=now,
        ),
        build_review_queue_document(
            active_context,
            original_filename="recommended.pdf",
            processing_status=ProcessingStatus.REVIEW_RECOMMENDED,
            received_at=now + timedelta(minutes=1),
        ),
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/review-queue?status={status_filter}")

    assert response.status_code == 200
    assert [item["original_filename"] for item in response.json()["items"]] == [expected_filename]


def test_review_queue_excludes_non_review_statuses(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    fake_session.source_documents = [
        build_review_queue_document(
            active_context,
            original_filename=f"{processing_status.value}.pdf",
            processing_status=processing_status,
            received_at=now + timedelta(minutes=index),
        )
        for index, processing_status in enumerate(
            [
                ProcessingStatus.STORED,
                ProcessingStatus.PROCESSED,
                ProcessingStatus.FAILED,
                ProcessingStatus.REJECTED,
            ]
        )
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/review-queue")

    assert response.status_code == 200
    assert response.json() == {"items": []}


def test_review_queue_excludes_soft_deleted_and_other_company_documents(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    now = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    active_document = build_review_queue_document(
        active_context,
        original_filename="active.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=now,
    )
    deleted_document = build_review_queue_document(
        active_context,
        original_filename="deleted.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=now + timedelta(minutes=1),
    )
    deleted_document.deleted_at = now + timedelta(minutes=2)
    deleted_document.deleted_by_user_id = active_context.user.id
    other_company_document = build_review_queue_document(
        active_context,
        original_filename="other-company.pdf",
        processing_status=ProcessingStatus.REVIEW_RECOMMENDED,
        received_at=now + timedelta(minutes=3),
        company_id=uuid4(),
    )
    fake_session.source_documents = [active_document, deleted_document, other_company_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/review-queue")

    assert response.status_code == 200
    assert [item["original_filename"] for item in response.json()["items"]] == ["active.pdf"]


def test_review_queue_orders_by_received_at_and_id_desc_and_respects_limit(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    same_received_at = datetime(2026, 6, 23, 6, 10, tzinfo=UTC)
    older_received_at = same_received_at - timedelta(minutes=5)
    lower_id = UUID("00000000-0000-4000-8000-000000000001")
    higher_id = UUID("00000000-0000-4000-8000-000000000002")
    fake_session.source_documents = [
        build_review_queue_document(
            active_context,
            original_filename="older.pdf",
            processing_status=ProcessingStatus.REVIEW_REQUIRED,
            received_at=older_received_at,
        ),
        build_review_queue_document(
            active_context,
            original_filename="same-time-lower-id.pdf",
            processing_status=ProcessingStatus.REVIEW_REQUIRED,
            received_at=same_received_at,
            document_id=lower_id,
        ),
        build_review_queue_document(
            active_context,
            original_filename="same-time-higher-id.pdf",
            processing_status=ProcessingStatus.REVIEW_RECOMMENDED,
            received_at=same_received_at,
            document_id=higher_id,
        ),
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/review-queue?limit=2")

    assert response.status_code == 200
    assert [item["original_filename"] for item in response.json()["items"]] == [
        "same-time-higher-id.pdf",
        "same-time-lower-id.pdf",
    ]


def test_review_queue_response_shape_excludes_review_runtime_fields(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    fake_session.source_documents = [
        build_review_queue_document(
            active_context,
            original_filename="required.pdf",
            processing_status=ProcessingStatus.REVIEW_REQUIRED,
            received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
        )
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get("/source-documents/review-queue")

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
    }
    assert "company_id" not in item
    assert "review_status" not in item
    assert "review_reasons" not in item
    assert "confidence" not in item
    assert "extraction_result" not in item
    assert "audit_event" not in item
    assert "financial_movement_id" not in item


def test_review_queue_rejects_invalid_review_status(monkeypatch) -> None:
    client = build_client(monkeypatch, FakeSession(), build_active_context())

    response = client.get("/source-documents/review-queue?status=stored")

    assert response.status_code == 422
    assert response.json() == {
        "detail": {
            "code": "invalid_review_queue_status",
            "allowed_values": ["review_recommended", "review_required"],
        }
    }


def build_confirm_review_decision(
    active_context: ActiveContext,
    source_document: SourceDocument,
) -> SourceDocumentReviewDecision:
    review_decision = SourceDocumentReviewDecision(
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        decision_type="confirm",
        decided_by_user_id=active_context.user.id,
        decided_at=datetime(2026, 6, 23, 6, 20, tzinfo=UTC),
        previous_processing_status=ProcessingStatus.REVIEW_REQUIRED,
        new_processing_status=ProcessingStatus.PROCESSED,
        confirmation_note=None,
    )
    review_decision.id = uuid4()
    return review_decision


def build_review_correction(
    active_context: ActiveContext,
    source_document: SourceDocument,
    *,
    correction_version: int = 1,
    invoice_number: str | None = "0003-00001234",
) -> SourceDocumentReviewCorrection:
    fields = {
        "documentType": "received_invoice",
        "invoiceFiscalType": "factura_a",
        "invoiceNumber": invoice_number,
        "documentDate": None,
        "counterpartyName": "Proveedor Uno SA",
        "counterpartyTaxId": None,
        "totalAmount": 121000.0,
        "currency": "ARS",
    }
    review_correction = SourceDocumentReviewCorrection(
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        correction_version=correction_version,
        corrected_by_user_id=active_context.user.id,
        corrected_at=datetime(2026, 6, 23, 6, 20, tzinfo=UTC),
        correction_reason="manual review",
        schema_version="source_document_review_correction.v1",
        corrected_result={
            "schemaVersion": "source_document_review_correction.v1",
            "source": "human_review_correction",
            "sourceDocumentId": str(source_document.id),
            "correctionVersion": correction_version,
            "fields": fields,
        },
        field_changes={
            "invoiceNumber": {
                "previousValue": None,
                "newValue": invoice_number,
            }
        },
        base_extraction_reference=None,
        audit_event_name="review_correction_applied",
    )
    review_correction.id = uuid4()
    return review_correction


def build_review_rejection(
    active_context: ActiveContext,
    source_document: SourceDocument,
    *,
    previous_processing_status: ProcessingStatus = ProcessingStatus.REVIEW_REQUIRED,
) -> SourceDocumentReviewRejection:
    review_rejection = SourceDocumentReviewRejection(
        company_id=active_context.company.id,
        source_document_id=source_document.id,
        rejected_by_user_id=active_context.user.id,
        rejected_at=datetime(2026, 6, 23, 6, 25, tzinfo=UTC),
        rejection_reason="unsupported_document",
        rejection_note="Not a supported business document.",
        previous_processing_status=previous_processing_status,
        new_processing_status=ProcessingStatus.REJECTED,
        audit_event_name="review_decision_rejected",
    )
    review_rejection.id = uuid4()
    return review_rejection


@pytest.mark.parametrize(
    "processing_status",
    [
        ProcessingStatus.REVIEW_REQUIRED,
        ProcessingStatus.REVIEW_RECOMMENDED,
    ],
)
def test_create_review_correction_persists_human_snapshot(
    monkeypatch,
    processing_status: ProcessingStatus,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=processing_status,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/corrections",
        json={
            "correctionReason": "  verified against PDF  ",
            "fields": {
                "documentType": "received_invoice",
                "invoiceFiscalType": "factura_a",
                "invoiceNumber": "0003-00001234",
                "documentDate": "2026-06-20",
                "counterpartyName": "Proveedor Uno SA",
                "counterpartyTaxId": "30711222334",
                "totalAmount": 121000,
                "currency": "ars",
            },
        },
    )

    assert response.status_code == 200
    assert source_document.processing_status == processing_status
    assert fake_session.source_document_for_update_seen is True
    assert len(fake_session.source_document_review_corrections) == 1
    review_correction = fake_session.source_document_review_corrections[0]
    assert review_correction.correction_version == 1
    assert review_correction.corrected_by_user_id == active_context.user.id
    assert review_correction.correction_reason == "verified against PDF"
    assert review_correction.audit_event_name == "review_correction_applied"
    assert review_correction.corrected_result["source"] == "human_review_correction"
    assert review_correction.corrected_result["fields"]["currency"] == "ARS"
    assert fake_session.committed is True

    body = response.json()
    assert UUID(body["id"]) == review_correction.id
    assert body["sourceDocumentId"] == str(source_document.id)
    assert body["correctionVersion"] == 1
    assert body["correctedByUserId"] == str(active_context.user.id)
    assert body["correctionReason"] == "verified against PDF"
    assert body["schemaVersion"] == "source_document_review_correction.v1"
    assert body["correctedResult"]["fields"]["invoiceNumber"] == "0003-00001234"
    assert body["fieldChanges"]["invoiceNumber"]["previousValue"] is None
    assert body["fieldChanges"]["invoiceNumber"]["newValue"] == "0003-00001234"
    assert body["auditEventName"] == "review_correction_applied"
    assert "financialMovement" not in body
    assert "rawExtraction" not in body


def test_create_review_correction_appends_new_version_with_prior_and_new_values(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    existing_review_correction = build_review_correction(
        active_context,
        source_document,
        correction_version=1,
        invoice_number="0003-00001234",
    )
    fake_session.source_documents = [source_document]
    fake_session.source_document_review_corrections = [existing_review_correction]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/corrections",
        json={
            "fields": {
                "documentType": "received_invoice",
                "invoiceFiscalType": "factura_a",
                "invoiceNumber": "0003-00009999",
                "totalAmount": 121000,
                "currency": "ARS",
            }
        },
    )

    assert response.status_code == 200
    assert len(fake_session.source_document_review_corrections) == 2
    assert fake_session.source_document_review_corrections[0] is existing_review_correction
    new_review_correction = fake_session.source_document_review_corrections[1]
    assert new_review_correction.correction_version == 2
    assert new_review_correction.field_changes["invoiceNumber"] == {
        "previousValue": "0003-00001234",
        "newValue": "0003-00009999",
    }
    assert response.json()["correctionVersion"] == 2
    assert response.json()["fieldChanges"]["invoiceNumber"] == {
        "previousValue": "0003-00001234",
        "newValue": "0003-00009999",
    }


def test_create_review_correction_normalizes_empty_fields(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/corrections",
        json={
            "correctionReason": "   ",
            "fields": {
                "documentType": "   ",
                "invoiceFiscalType": "",
                "invoiceNumber": "  ",
                "documentDate": "",
                "counterpartyName": " Proveedor Uno SA ",
                "counterpartyTaxId": "",
                "totalAmount": None,
                "currency": " ars ",
            },
        },
    )

    assert response.status_code == 200
    body = response.json()
    fields = body["correctedResult"]["fields"]
    assert body["correctionReason"] is None
    assert fields["documentType"] is None
    assert fields["invoiceFiscalType"] is None
    assert fields["invoiceNumber"] is None
    assert fields["documentDate"] is None
    assert fields["counterpartyName"] == "Proveedor Uno SA"
    assert fields["counterpartyTaxId"] is None
    assert fields["totalAmount"] is None
    assert fields["currency"] == "ARS"


def test_create_review_correction_returns_404_for_other_company_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="other-company.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
        company_id=uuid4(),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/corrections",
        json={"fields": {"invoiceNumber": "0001"}},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert fake_session.source_document_review_corrections == []


def test_create_review_correction_returns_404_for_soft_deleted_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="deleted.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.deleted_at = datetime(2026, 6, 23, 6, 12, tzinfo=UTC)
    source_document.deleted_by_user_id = active_context.user.id
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/corrections",
        json={"fields": {"invoiceNumber": "0001"}},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert fake_session.source_document_review_corrections == []


def test_create_review_correction_returns_404_for_missing_document(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())

    response = client.post(
        f"/source-documents/{uuid4()}/review/corrections",
        json={"fields": {"invoiceNumber": "0001"}},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}


@pytest.mark.parametrize(
    "processing_status",
    [
        ProcessingStatus.UPLOADED,
        ProcessingStatus.STORED,
        ProcessingStatus.PROCESSING,
        ProcessingStatus.PROCESSED,
        ProcessingStatus.FAILED,
        ProcessingStatus.REJECTED,
    ],
)
def test_create_review_correction_returns_409_for_invalid_statuses(
    monkeypatch,
    processing_status: ProcessingStatus,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename=f"{processing_status.value}.pdf",
        processing_status=processing_status,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/corrections",
        json={"fields": {"invoiceNumber": "0001"}},
    )

    assert response.status_code == 409
    assert response.json() == {
        "detail": {
            "code": "invalid_review_correction_status",
            "processing_status": processing_status.value,
            "allowed_values": ["review_recommended", "review_required"],
        }
    }
    assert source_document.processing_status == processing_status
    assert fake_session.source_document_review_corrections == []


def test_source_document_detail_returns_latest_review_correction(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    older_review_correction = build_review_correction(
        active_context,
        source_document,
        correction_version=1,
        invoice_number="0003-00001234",
    )
    latest_review_correction = build_review_correction(
        active_context,
        source_document,
        correction_version=2,
        invoice_number="0003-00009999",
    )
    fake_session.source_documents = [source_document]
    fake_session.source_document_review_corrections = [
        older_review_correction,
        latest_review_correction,
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    assert body["reviewCorrection"]["id"] == str(latest_review_correction.id)
    assert body["reviewCorrection"]["correctionVersion"] == 2
    assert body["reviewCorrection"]["auditEventName"] == "review_correction_applied"
    assert body["extraction"]["status"] == "not_available"
    assert body["review"]["status"] == "not_evaluated"


@pytest.mark.parametrize(
    "processing_status",
    [
        ProcessingStatus.REVIEW_REQUIRED,
        ProcessingStatus.REVIEW_RECOMMENDED,
    ],
)
def test_reject_review_marks_review_document_rejected(
    monkeypatch,
    processing_status: ProcessingStatus,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=processing_status,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document_object = build_source_document_object(source_document=source_document)
    source_document.objects = [source_document_object]
    existing_correction = build_review_correction(active_context, source_document)
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    fake_session.source_document_review_corrections = [existing_correction]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={
            "rejectionReason": "unsupported_document",
            "rejectionNote": "  Not a supported document.  ",
        },
    )

    assert response.status_code == 200
    assert source_document.processing_status == ProcessingStatus.REJECTED
    assert source_document.storage_status == StorageStatus.STORED
    assert source_document.objects == [source_document_object]
    assert fake_session.source_document_review_corrections == [existing_correction]
    assert fake_session.source_document_review_decisions == []
    assert fake_session.source_document_for_update_seen is True
    assert len(fake_session.source_document_review_rejections) == 1
    review_rejection = fake_session.source_document_review_rejections[0]
    assert review_rejection.rejected_by_user_id == active_context.user.id
    assert review_rejection.rejected_at.tzinfo is not None
    assert review_rejection.rejection_reason == "unsupported_document"
    assert review_rejection.rejection_note == "Not a supported document."
    assert review_rejection.previous_processing_status == processing_status
    assert review_rejection.new_processing_status == ProcessingStatus.REJECTED
    assert review_rejection.audit_event_name == "review_decision_rejected"
    assert fake_session.committed is True

    body = response.json()
    assert UUID(body["rejectionId"]) == review_rejection.id
    assert body["sourceDocumentId"] == str(source_document.id)
    assert body["previousProcessingStatus"] == processing_status.value
    assert body["newProcessingStatus"] == "rejected"
    assert body["rejectedByUserId"] == str(active_context.user.id)
    assert body["rejectionReason"] == "unsupported_document"
    assert body["rejectionNote"] == "Not a supported document."
    assert body["auditEventName"] == "review_decision_rejected"
    assert "financialMovement" not in body


def test_reject_review_requires_valid_rejection_reason(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "free_text_reason"},
    )

    assert response.status_code == 422
    assert fake_session.source_document_review_rejections == []
    assert source_document.processing_status == ProcessingStatus.REVIEW_REQUIRED


def test_reject_review_normalizes_empty_optional_note(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "other", "rejectionNote": "   "},
    )

    assert response.status_code == 200
    assert fake_session.source_document_review_rejections[0].rejection_note is None
    assert response.json()["rejectionNote"] is None


def test_reject_review_returns_404_for_other_company_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="other-company.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
        company_id=uuid4(),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "wrong_company"},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert fake_session.source_document_review_rejections == []


def test_reject_review_returns_404_for_soft_deleted_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="deleted.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.deleted_at = datetime(2026, 6, 23, 6, 12, tzinfo=UTC)
    source_document.deleted_by_user_id = active_context.user.id
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "invalid_document"},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert fake_session.source_document_review_rejections == []


def test_reject_review_returns_404_for_missing_document(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())

    response = client.post(
        f"/source-documents/{uuid4()}/review/reject",
        json={"rejectionReason": "invalid_document"},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}


@pytest.mark.parametrize(
    "processing_status",
    [
        ProcessingStatus.UPLOADED,
        ProcessingStatus.STORED,
        ProcessingStatus.PROCESSING,
        ProcessingStatus.PROCESSED,
        ProcessingStatus.FAILED,
    ],
)
def test_reject_review_returns_409_for_invalid_statuses(
    monkeypatch,
    processing_status: ProcessingStatus,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename=f"{processing_status.value}.pdf",
        processing_status=processing_status,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "invalid_document"},
    )

    assert response.status_code == 409
    assert response.json() == {
        "detail": {
            "code": "invalid_review_rejection_status",
            "processing_status": processing_status.value,
            "allowed_values": ["review_recommended", "review_required"],
        }
    }
    assert source_document.processing_status == processing_status
    assert fake_session.source_document_review_rejections == []


def test_reject_review_returns_409_for_confirmed_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="confirmed.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    review_decision = build_confirm_review_decision(active_context, source_document)
    fake_session.source_documents = [source_document]
    fake_session.source_document_review_decisions = [review_decision]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "invalid_document"},
    )

    assert response.status_code == 409
    assert response.json() == {"detail": {"code": "document_already_confirmed"}}
    assert source_document.processing_status == ProcessingStatus.REVIEW_REQUIRED
    assert fake_session.source_document_review_rejections == []


def test_reject_review_is_idempotent_for_previously_rejected_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="rejected.pdf",
        processing_status=ProcessingStatus.REJECTED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    review_rejection = build_review_rejection(active_context, source_document)
    fake_session.source_documents = [source_document]
    fake_session.source_document_review_rejections = [review_rejection]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "other", "rejectionNote": "different note"},
    )

    assert response.status_code == 200
    assert len(fake_session.source_document_review_rejections) == 1
    assert fake_session.source_document_review_rejections[0] is review_rejection
    assert response.json()["rejectionId"] == str(review_rejection.id)
    assert response.json()["rejectionReason"] == "unsupported_document"


def test_reject_review_handles_unique_constraint_collision_idempotently(
    monkeypatch,
) -> None:
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    existing_review_rejection = build_review_rejection(active_context, source_document)
    fake_session = RejectReviewIntegrityErrorSession(existing_review_rejection)
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "unsupported_document"},
    )

    assert response.status_code == 200
    assert fake_session.rollback_called is True
    assert source_document.processing_status == ProcessingStatus.REJECTED
    assert len(fake_session.source_document_review_rejections) == 1
    assert fake_session.source_document_review_rejections[0] is existing_review_rejection
    assert response.json()["rejectionId"] == str(existing_review_rejection.id)
    assert response.json()["newProcessingStatus"] == "rejected"


def test_reject_review_returns_409_for_rejected_without_rejection_decision(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="rejected.pdf",
        processing_status=ProcessingStatus.REJECTED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/reject",
        json={"rejectionReason": "other"},
    )

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "invalid_review_rejection_status"
    assert response.json()["detail"]["processing_status"] == "rejected"


def test_source_document_detail_returns_review_rejection(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="rejected.pdf",
        processing_status=ProcessingStatus.REJECTED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    review_rejection = build_review_rejection(active_context, source_document)
    fake_session.source_documents = [source_document]
    fake_session.source_document_review_rejections = [review_rejection]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    assert body["reviewRejection"]["rejectionId"] == str(review_rejection.id)
    assert body["reviewRejection"]["auditEventName"] == "review_decision_rejected"
    assert body["reviewRejection"]["newProcessingStatus"] == "rejected"
    assert body["reviewCorrection"] is None
    assert body["extraction"]["status"] == "not_available"
    assert body["review"]["status"] == "not_evaluated"


@pytest.mark.parametrize(
    "processing_status",
    [
        ProcessingStatus.REVIEW_REQUIRED,
        ProcessingStatus.REVIEW_RECOMMENDED,
    ],
)
def test_confirm_review_decision_marks_review_document_processed(
    monkeypatch,
    processing_status: ProcessingStatus,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=processing_status,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document_object = build_source_document_object(source_document=source_document)
    source_document.objects = [source_document_object]
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(
        f"/source-documents/{source_document.id}/review/confirm",
        json={"confirmationNote": "  listo para procesar  "},
    )

    assert response.status_code == 200
    assert source_document.processing_status == ProcessingStatus.PROCESSED
    assert source_document.storage_status == StorageStatus.STORED
    assert source_document.objects == [source_document_object]
    assert len(fake_session.source_document_review_decisions) == 1
    review_decision = fake_session.source_document_review_decisions[0]
    assert review_decision.decision_type == "confirm"
    assert review_decision.decided_by_user_id == active_context.user.id
    assert review_decision.decided_at.tzinfo is not None
    assert review_decision.previous_processing_status == processing_status
    assert review_decision.new_processing_status == ProcessingStatus.PROCESSED
    assert review_decision.confirmation_note == "listo para procesar"
    assert fake_session.committed is True

    body = response.json()
    assert UUID(body["id"]) == review_decision.id
    assert body["sourceDocumentId"] == str(source_document.id)
    assert body["decisionType"] == "confirm"
    assert body["previousProcessingStatus"] == processing_status.value
    assert body["newProcessingStatus"] == "processed"
    assert body["decidedByUserId"] == str(active_context.user.id)
    assert body["confirmationNote"] == "listo para procesar"
    assert body["auditEventName"] == "review_decision_confirmed"
    assert "financialMovement" not in body
    assert "extractionResult" not in body
    assert "reviewReasons" not in body


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"confirmationNote": ""},
        {"confirmationNote": "   "},
    ],
)
def test_confirm_review_decision_normalizes_empty_confirmation_note(monkeypatch, payload) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json=payload)

    assert response.status_code == 200
    assert fake_session.source_document_review_decisions[0].confirmation_note is None
    assert response.json()["confirmationNote"] is None


def test_confirm_review_decision_accepts_empty_body(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm")

    assert response.status_code == 200
    assert response.json()["confirmationNote"] is None


def test_confirm_review_decision_returns_404_for_other_company_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="other-company.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
        company_id=uuid4(),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json={})

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert fake_session.source_document_review_decisions == []


def test_confirm_review_decision_returns_404_for_soft_deleted_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="deleted.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.deleted_at = datetime(2026, 6, 23, 6, 12, tzinfo=UTC)
    source_document.deleted_by_user_id = active_context.user.id
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json={})

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert fake_session.source_document_review_decisions == []


def test_confirm_review_decision_returns_404_for_missing_document(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())

    response = client.post(f"/source-documents/{uuid4()}/review/confirm", json={})

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}


@pytest.mark.parametrize(
    "processing_status",
    [
        ProcessingStatus.UPLOADED,
        ProcessingStatus.STORED,
        ProcessingStatus.PROCESSING,
        ProcessingStatus.FAILED,
        ProcessingStatus.REJECTED,
    ],
)
def test_confirm_review_decision_returns_409_for_invalid_statuses(
    monkeypatch,
    processing_status: ProcessingStatus,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename=f"{processing_status.value}.pdf",
        processing_status=processing_status,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json={})

    assert response.status_code == 409
    assert response.json() == {
        "detail": {
            "code": "invalid_review_confirmation_status",
            "processing_status": processing_status.value,
            "allowed_values": ["review_recommended", "review_required"],
        }
    }
    assert source_document.processing_status == processing_status
    assert fake_session.source_document_review_decisions == []


def test_confirm_review_decision_is_idempotent_for_previously_confirmed_document(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="processed.pdf",
        processing_status=ProcessingStatus.PROCESSED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    review_decision = build_confirm_review_decision(active_context, source_document)
    fake_session.source_documents = [source_document]
    fake_session.source_document_review_decisions = [review_decision]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json={})

    assert response.status_code == 200
    assert len(fake_session.source_document_review_decisions) == 1
    assert fake_session.source_document_review_decisions[0] is review_decision
    assert response.json()["id"] == str(review_decision.id)
    assert response.json()["newProcessingStatus"] == "processed"


def test_confirm_review_decision_handles_unique_constraint_collision_idempotently(
    monkeypatch,
) -> None:
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="review.pdf",
        processing_status=ProcessingStatus.REVIEW_REQUIRED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    existing_review_decision = build_confirm_review_decision(active_context, source_document)
    fake_session = ConfirmReviewIntegrityErrorSession(existing_review_decision)
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json={})

    assert response.status_code == 200
    assert fake_session.rollback_called is True
    assert source_document.processing_status == ProcessingStatus.PROCESSED
    assert len(fake_session.source_document_review_decisions) == 1
    assert fake_session.source_document_review_decisions[0] is existing_review_decision
    assert response.json()["id"] == str(existing_review_decision.id)
    assert response.json()["previousProcessingStatus"] == "review_required"
    assert response.json()["newProcessingStatus"] == "processed"


def test_confirm_review_decision_returns_409_for_processed_without_confirm_decision(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_review_queue_document(
        active_context,
        original_filename="processed.pdf",
        processing_status=ProcessingStatus.PROCESSED,
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.post(f"/source-documents/{source_document.id}/review/confirm", json={})

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "invalid_review_confirmation_status"
    assert response.json()["detail"]["processing_status"] == "processed"


def test_confirm_review_decision_returns_clear_error_without_active_context(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session)

    def unavailable_context(session) -> ActiveContext:
        raise ActiveContextUnavailableError

    monkeypatch.setattr(source_documents_api, "resolve_active_context", unavailable_context)

    response = client.post(f"/source-documents/{uuid4()}/review/confirm", json={})

    assert response.status_code == 409
    assert response.json() == {"detail": "active_context_not_available"}


def test_source_document_detail_returns_active_company_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="factura-a.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    assert UUID(body["id"]) == source_document.id
    assert body["sourceChannel"] == "manual_upload"
    assert body["originalFilename"] == "factura-a.pdf"
    assert body["contentType"] == "application/pdf"
    assert body["fileSizeBytes"] == 12345
    assert body["evidenceTypeHint"] == "invoice"
    assert body["processingStatus"] == "uploaded"
    assert body["storageStatus"] == "not_stored"
    assert body["uploadedByUserId"] == str(active_context.user.id)


def test_source_document_detail_returns_404_for_other_company_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    other_company_document = build_source_document(
        company_id=uuid4(),
        uploaded_by_user_id=active_context.user.id,
        original_filename="other-company.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [other_company_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{other_company_document.id}/detail")

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}


def test_source_document_detail_returns_404_for_missing_document(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, build_active_context())

    response = client.get(f"/source-documents/{uuid4()}/detail")

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}


def test_source_document_detail_returns_404_for_soft_deleted_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="deleted.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.deleted_at = datetime(2026, 6, 23, 6, 12, tzinfo=UTC)
    source_document.deleted_by_user_id = active_context.user.id
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}


def test_source_document_detail_returns_clear_error_without_active_context(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session)

    def unavailable_context(session) -> ActiveContext:
        raise ActiveContextUnavailableError("active_context_not_available")

    monkeypatch.setattr(source_documents_api, "resolve_active_context", unavailable_context)

    response = client.get(f"/source-documents/{uuid4()}/detail")

    assert response.status_code == 409
    assert response.json() == {"detail": "active_context_not_available"}


def test_source_document_detail_without_evidence_returns_safe_placeholders(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="metadata-only.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    assert body["evidence"] == {
        "status": "not_stored",
        "objects": [],
        "access": {
            "available": False,
            "reason": "secure_access_not_implemented",
        },
    }
    assert body["extraction"] == {
        "status": "not_available",
        "result": None,
        "summary": {
            "documentType": None,
            "invoiceFiscalType": None,
            "overallConfidence": None,
            "fieldCount": 0,
        },
    }
    assert body["reviewCorrection"] is None
    assert body["reviewRejection"] is None
    assert body["review"] == {
        "recommendationLevel": None,
        "reasons": [],
        "blockingReasons": [],
        "status": "not_evaluated",
    }
    assert body["warnings"] == []
    assert body["conflicts"] == []
    assert body["missingFields"] == []


def test_source_document_detail_returns_latest_extraction(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="invoice.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document_object = build_source_document_object(source_document=source_document)
    source_document.objects = [source_document_object]
    extraction_result = {
        "schemaVersion": "extraction_result.v1",
        "sourceDocumentId": str(source_document.id),
        "sourceEvidence": {
            "sourceDocumentId": str(source_document.id),
            "objectId": str(source_document_object.id),
            "objectRole": "original",
        },
        "documentType": "received_invoice",
        "invoiceFiscalType": "factura_a",
        "overallConfidence": 0.96,
        "fields": [
            {
                "key": "invoice_number",
                "value": "0003-00001234",
                "confidence": 0.98,
                "status": "extracted",
            }
        ],
        "warnings": [],
        "conflicts": [],
        "missingFields": [],
        "provider": {
            "providerName": "example_provider",
            "modelName": "example-model",
        },
        "rawOutputReference": None,
        "extractedAt": "2026-06-23T08:00:05.000Z",
    }
    fake_session.source_documents = [source_document]
    fake_session.source_document_extractions = [
        SourceDocumentExtraction(
            id=uuid4(),
            company_id=active_context.company.id,
            source_document_id=source_document.id,
            source_document_object_id=source_document_object.id,
            extraction_version=2,
            schema_version="extraction_result.v1",
            extraction_status=ExtractionStatus.SUCCEEDED,
            extraction_result=extraction_result,
            provider_metadata={
                "provider": "example_provider",
                "providerType": "structured_extraction",
                "model": "example-model",
                "providerVersion": "1.0.0",
                "schemaVersion": "extraction_result.v1",
            },
            document_type="received_invoice",
            invoice_fiscal_type="factura_a",
            overall_confidence=0.96,
            field_count=1,
            completed_at=datetime(2026, 6, 23, 8, 0, 5, tzinfo=UTC),
        )
    ]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    assert body["extraction"]["status"] == "succeeded"
    assert body["extraction"]["result"] == extraction_result
    assert body["extraction"]["summary"] == {
        "documentType": "received_invoice",
        "invoiceFiscalType": "factura_a",
        "overallConfidence": 0.96,
        "fieldCount": 1,
    }
    assert body["review"]["status"] == "not_evaluated"
    assert "providerMetadata" not in body["extraction"]
    assert "storageKey" not in body


def test_source_document_detail_with_evidence_returns_allowed_object_metadata(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="stored.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.storage_status = StorageStatus.STORED
    source_document.processing_status = ProcessingStatus.STORED
    source_document.objects = [build_source_document_object(source_document=source_document)]
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    assert body["evidence"]["status"] == "stored"
    assert body["evidence"]["access"] == {
        "available": False,
        "reason": "secure_access_not_implemented",
    }
    assert body["evidence"]["objects"] == [
        {
            "id": str(source_document.objects[0].id),
            "objectRole": "original",
            "contentType": "application/pdf",
            "contentLengthBytes": 12345,
            "checksum": "sha256:example",
            "storedAt": source_document.objects[0].stored_at.isoformat().replace("+00:00", "Z"),
        }
    ]


def test_source_document_detail_response_shape_excludes_out_of_scope_fields(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="factura-a.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.objects = [build_source_document_object(source_document=source_document)]
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    body = response.json()
    serialized_body = str(body)
    assert "company_id" not in body
    assert "companyId" not in body
    assert "storage_key" not in serialized_body
    assert "storageKey" not in serialized_body
    assert "storage_bucket" not in serialized_body
    assert "storageBucket" not in serialized_body
    assert "storage_provider" not in serialized_body
    assert "storageProvider" not in serialized_body
    assert "etag" not in serialized_body.lower()
    assert "signedUrl" not in serialized_body
    assert "previewUrl" not in serialized_body
    assert "fileBytes" not in serialized_body
    assert "rawBytes" not in serialized_body
    assert "ocr" not in serialized_body.lower()
    assert "aiResult" not in serialized_body
    assert "ai_result" not in serialized_body
    assert "reviewAction" not in serialized_body
    assert "audit" not in serialized_body.lower()
    assert "financialMovement" not in serialized_body


def test_soft_delete_source_document_marks_reference_without_changing_status_or_objects(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="stored.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.processing_status = ProcessingStatus.STORED
    source_document.storage_status = StorageStatus.STORED
    source_document.objects = [build_source_document_object(source_document=source_document)]
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.request(
        "DELETE",
        f"/source-documents/{source_document.id}",
        json={"deletionReason": "Duplicated upload"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == str(source_document.id)
    assert body["deletedAt"]
    assert body["deletedByUserId"] == str(active_context.user.id)
    assert body["deletionReason"] == "Duplicated upload"
    assert body["auditEventName"] == "source_document_soft_deleted"
    assert source_document.deleted_at is not None
    assert source_document.deleted_by_user_id == active_context.user.id
    assert source_document.deletion_reason == "Duplicated upload"
    assert source_document.processing_status == ProcessingStatus.STORED
    assert source_document.storage_status == StorageStatus.STORED
    assert source_document.objects
    assert fake_session.committed is True


def test_soft_delete_source_document_does_not_use_storage_provider(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    storage_provider = RecordingStorageProvider()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="stored.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.objects = [build_source_document_object(source_document=source_document)]
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context, storage_provider)

    response = client.request("DELETE", f"/source-documents/{source_document.id}")

    assert response.status_code == 200
    assert storage_provider.put_requests == []
    assert storage_provider.access_requests == []
    assert source_document.objects


def test_soft_delete_source_document_is_company_scoped(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    other_company_document = build_source_document(
        company_id=uuid4(),
        uploaded_by_user_id=active_context.user.id,
        original_filename="other-company.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    fake_session.source_documents = [other_company_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.request("DELETE", f"/source-documents/{other_company_document.id}")

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_not_found"}
    assert other_company_document.deleted_at is None


def test_soft_delete_source_document_returns_clear_error_without_active_context(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session)

    def unavailable_context(session) -> ActiveContext:
        raise ActiveContextUnavailableError("active_context_not_available")

    monkeypatch.setattr(source_documents_api, "resolve_active_context", unavailable_context)

    response = client.request("DELETE", f"/source-documents/{uuid4()}")

    assert response.status_code == 409
    assert response.json() == {"detail": "active_context_not_available"}


def test_soft_delete_source_document_is_idempotent_without_overwriting_metadata(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    original_deleted_at = datetime(2026, 6, 23, 6, 12, tzinfo=UTC)
    original_deleted_by_user_id = uuid4()
    source_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="already-deleted.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.deleted_at = original_deleted_at
    source_document.deleted_by_user_id = original_deleted_by_user_id
    source_document.deletion_reason = "Original reason"
    fake_session.source_documents = [source_document]
    client = build_client(monkeypatch, fake_session, active_context)

    response = client.request(
        "DELETE",
        f"/source-documents/{source_document.id}",
        json={"deletionReason": "New reason"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["deletedAt"] == original_deleted_at.isoformat().replace("+00:00", "Z")
    assert body["deletedByUserId"] == str(original_deleted_by_user_id)
    assert body["deletionReason"] == "Original reason"
    assert source_document.deleted_at == original_deleted_at
    assert source_document.deleted_by_user_id == original_deleted_by_user_id
    assert source_document.deletion_reason == "Original reason"


def build_document_with_evidence(
    active_context: ActiveContext,
    *,
    document_company_id: UUID | None = None,
    object_company_id: UUID | None = None,
) -> tuple[SourceDocument, SourceDocumentObject]:
    source_document = build_source_document(
        company_id=document_company_id or active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="stored.pdf",
        received_at=datetime(2026, 6, 23, 6, 10, tzinfo=UTC),
    )
    source_document.storage_status = StorageStatus.STORED
    source_document.processing_status = ProcessingStatus.STORED
    source_document_object = build_source_document_object(source_document=source_document)
    if object_company_id is not None:
        source_document_object.company_id = object_company_id
    source_document.objects = [source_document_object]
    return source_document, source_document_object


def test_source_document_evidence_access_returns_temporary_reference(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    storage_provider = RecordingStorageProvider()
    client = build_client(
        monkeypatch,
        fake_session,
        active_context,
        storage_provider,
        storage_access_url_ttl_seconds=123,
    )

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 200
    assert response.json() == {
        "available": True,
        "accessType": "temporary_reference",
        "method": "GET",
        "url": f"memory://controlled-evidence-access/{source_document_object.id}",
        "expiresAt": "2026-06-23T06:15:00Z",
        "expiresInSeconds": 123,
    }
    assert storage_provider.access_requests == [
        (
            StorageObjectReference(
                provider="memory",
                bucket="controlpyme-local-evidence",
                key=source_document_object.storage_key,
            ),
            123,
        )
    ]


def test_source_document_evidence_access_returns_404_for_soft_deleted_document(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    source_document.deleted_at = datetime(2026, 6, 23, 6, 12, tzinfo=UTC)
    source_document.deleted_by_user_id = active_context.user.id
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    storage_provider = RecordingStorageProvider()
    client = build_client(monkeypatch, fake_session, active_context, storage_provider)

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_evidence_not_found"}
    assert storage_provider.access_requests == []


def test_source_document_evidence_access_returns_404_for_other_company_document(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(
        active_context,
        document_company_id=uuid4(),
    )
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_evidence_not_found"}


def test_source_document_evidence_access_returns_404_for_other_company_object(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(
        active_context,
        object_company_id=uuid4(),
    )
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_evidence_not_found"}


def test_source_document_evidence_access_returns_404_for_object_from_other_document(
    monkeypatch,
) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    other_document = build_source_document(
        company_id=active_context.company.id,
        uploaded_by_user_id=active_context.user.id,
        original_filename="other.pdf",
        received_at=datetime(2026, 6, 23, 6, 12, tzinfo=UTC),
    )
    source_document_object.source_document_id = other_document.id
    fake_session.source_documents = [source_document, other_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "source_document_evidence_not_found"}


def test_source_document_evidence_access_returns_409_without_active_context(monkeypatch) -> None:
    fake_session = FakeSession()
    client = build_client(monkeypatch, fake_session, storage_provider=RecordingStorageProvider())

    def unavailable_context(session) -> ActiveContext:
        raise ActiveContextUnavailableError("active_context_not_available")

    monkeypatch.setattr(source_documents_api, "resolve_active_context", unavailable_context)

    response = client.post(f"/source-documents/{uuid4()}/evidence/{uuid4()}/access")

    assert response.status_code == 409
    assert response.json() == {"detail": "active_context_not_available"}


def test_source_document_evidence_access_response_excludes_storage_internals(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "available",
        "accessType",
        "method",
        "url",
        "expiresAt",
        "expiresInSeconds",
    }
    serialized_body = str(body)
    assert "storage_key" not in serialized_body
    assert "storageKey" not in serialized_body
    assert "storage_bucket" not in serialized_body
    assert "storageBucket" not in serialized_body
    assert "storage_provider" not in serialized_body
    assert "storageProvider" not in serialized_body
    assert "controlpyme-local-evidence" not in serialized_body
    assert source_document_object.storage_key not in serialized_body
    assert "etag" not in serialized_body.lower()
    assert "bytes" not in serialized_body.lower()


def test_source_document_evidence_access_provider_error_is_controlled(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context, FailingAccessStorageProvider())

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access"
    )

    assert response.status_code == 502
    assert response.json() == {"detail": {"code": "evidence_access_reference_failed"}}
    assert "provider internal failure" not in response.text


def test_source_document_evidence_access_rejects_client_scope_fields(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    client = build_client(monkeypatch, fake_session, active_context, RecordingStorageProvider())

    response = client.post(
        f"/source-documents/{source_document.id}/evidence/{source_document_object.id}/access",
        json={"company_id": str(active_context.company.id), "storage_key": "client-key"},
    )

    assert response.status_code == 422
    assert response.json() == {
        "detail": {"code": "evidence_access_request_does_not_accept_client_scope"}
    }


def test_source_document_detail_does_not_generate_access_reference(monkeypatch) -> None:
    fake_session = FakeSession()
    active_context = build_active_context()
    source_document, source_document_object = build_document_with_evidence(active_context)
    fake_session.source_documents = [source_document]
    fake_session.source_document_objects = [source_document_object]
    storage_provider = RecordingStorageProvider()
    client = build_client(monkeypatch, fake_session, active_context, storage_provider)

    response = client.get(f"/source-documents/{source_document.id}/detail")

    assert response.status_code == 200
    assert response.json()["evidence"]["access"] == {
        "available": False,
        "reason": "secure_access_not_implemented",
    }
    assert storage_provider.access_requests == []
