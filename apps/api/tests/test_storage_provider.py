from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any, cast
from uuid import uuid4

import pytest

from controlpyme_api.api import dependencies
from controlpyme_api.config.settings import Settings, get_settings
from controlpyme_api.storage.config import (
    StorageProviderName,
    build_storage_config,
    create_storage_provider,
)
from controlpyme_api.storage.in_memory import InMemoryStorageProvider
from controlpyme_api.storage.provider import (
    ControlledAccessReference,
    PutObjectRequest,
    StorageObjectNotFoundError,
    StorageObjectReference,
    StoredObject,
    StoredObjectMetadata,
)


def build_recommended_object_key(company_id: str, source_document_id: str, extension: str) -> str:
    """Keep object keys opaque: no company names, user emails, or original filenames."""
    opaque_object_id = uuid4()
    return (
        f"companies/{company_id}/source-documents/{source_document_id}/"
        f"original/{opaque_object_id}{extension}"
    )


def test_in_memory_storage_provider_put_object_stores_bytes_and_returns_reference() -> None:
    provider = InMemoryStorageProvider()
    stored_object = provider.put_object(
        PutObjectRequest(
            key="companies/company-id/source-documents/document-id/original/object-id.pdf",
            content=b"pdf bytes",
            content_type="application/pdf",
            content_length=9,
            metadata={"source": "unit-test"},
        )
    )

    assert isinstance(stored_object, StoredObject)
    assert stored_object.reference == StorageObjectReference(
        provider="memory",
        bucket="controlpyme-local-evidence",
        key="companies/company-id/source-documents/document-id/original/object-id.pdf",
    )
    assert stored_object.content_type == "application/pdf"
    assert stored_object.content_length == 9
    assert stored_object.checksum
    assert stored_object.etag == stored_object.checksum
    assert stored_object.metadata == {"source": "unit-test"}


def test_in_memory_storage_provider_metadata_excludes_bytes() -> None:
    provider = InMemoryStorageProvider()
    stored_object = provider.put_object(
        PutObjectRequest(
            key="evidence/object.pdf",
            content=b"private bytes",
            content_type="application/pdf",
            content_length=13,
        )
    )

    metadata = provider.get_object_metadata(stored_object.reference)

    assert isinstance(metadata, StoredObjectMetadata)
    assert metadata.reference == stored_object.reference
    assert metadata.content_type == "application/pdf"
    assert metadata.content_length == 13
    assert metadata.checksum == stored_object.checksum
    assert metadata.etag == stored_object.etag
    assert not hasattr(metadata, "content")


def test_in_memory_storage_provider_object_exists_returns_true_and_false() -> None:
    provider = InMemoryStorageProvider()
    stored_object = provider.put_object(
        PutObjectRequest(
            key="evidence/object.pdf",
            content=b"private bytes",
            content_type="application/pdf",
            content_length=13,
        )
    )

    assert provider.object_exists(stored_object.reference) is True
    assert (
        provider.object_exists(
            StorageObjectReference(
                provider="memory",
                bucket="controlpyme-local-evidence",
                key="evidence/missing.pdf",
            )
        )
        is False
    )


def test_in_memory_storage_provider_create_access_reference_has_expiration() -> None:
    provider = InMemoryStorageProvider()
    stored_object = provider.put_object(
        PutObjectRequest(
            key="evidence/object.pdf",
            content=b"private bytes",
            content_type="application/pdf",
            content_length=13,
        )
    )
    before = datetime.now(UTC)

    access_reference = provider.create_access_reference(
        reference=stored_object.reference,
        expires_in_seconds=300,
    )

    assert isinstance(access_reference, ControlledAccessReference)
    assert access_reference.reference == stored_object.reference
    assert access_reference.method == "GET"
    assert access_reference.access_url == "memory://controlpyme-local-evidence/evidence/object.pdf"
    assert access_reference.expires_at > before


def test_in_memory_storage_provider_missing_object_raises_explicit_error() -> None:
    provider = InMemoryStorageProvider()

    with pytest.raises(StorageObjectNotFoundError, match="storage_object_not_found"):
        provider.get_object_metadata(
            StorageObjectReference(
                provider="memory",
                bucket="controlpyme-local-evidence",
                key="evidence/missing.pdf",
            )
        )


def test_storage_contract_does_not_expose_provider_specific_response_shape() -> None:
    stored_object_fields = set(StoredObject.__dataclass_fields__)
    metadata_fields = set(StoredObjectMetadata.__dataclass_fields__)

    assert "response" not in stored_object_fields
    assert "r2_response" not in stored_object_fields
    assert "s3_response" not in stored_object_fields
    assert "secret_access_key" not in stored_object_fields
    assert "response" not in metadata_fields
    assert "r2_response" not in metadata_fields
    assert "s3_response" not in metadata_fields
    assert "secret_access_key" not in metadata_fields


def test_storage_config_and_factory_create_memory_provider_without_r2_connection() -> None:
    settings = Settings(
        DATABASE_URL="postgresql+psycopg://user:pass@localhost:5432/db",
        STORAGE_PROVIDER="memory",
        STORAGE_ACCESS_URL_TTL_SECONDS=300,
    )
    config = build_storage_config(settings)

    provider = create_storage_provider(config)

    assert config.provider == StorageProviderName.MEMORY
    assert config.access_url_ttl_seconds == 300
    assert isinstance(provider, InMemoryStorageProvider)


def test_storage_dependency_reuses_app_scoped_provider(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost:5432/db")
    monkeypatch.setenv("STORAGE_PROVIDER", "memory")
    request = cast(Any, SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace())))

    first_provider = dependencies.get_storage_provider(request)
    second_provider = dependencies.get_storage_provider(request)

    assert first_provider is second_provider
    assert isinstance(first_provider, InMemoryStorageProvider)
    get_settings.cache_clear()


def test_storage_config_reads_r2_variables_without_requiring_real_values() -> None:
    settings = Settings(
        DATABASE_URL="postgresql+psycopg://user:pass@localhost:5432/db",
        STORAGE_PROVIDER="memory",
        STORAGE_ACCESS_URL_TTL_SECONDS=120,
        R2_ACCOUNT_ID="example-account",
        R2_BUCKET_NAME="example-bucket",
        R2_ACCESS_KEY_ID="example-access-key",
        R2_SECRET_ACCESS_KEY="example-secret-key",
        R2_S3_ENDPOINT="https://example.invalid",
    )
    config = build_storage_config(settings)

    assert config.s3_compatible.account_id == "example-account"
    assert config.s3_compatible.bucket_name == "example-bucket"
    assert config.s3_compatible.access_key_id == "example-access-key"
    assert config.s3_compatible.secret_access_key == "example-secret-key"
    assert config.s3_compatible.s3_endpoint == "https://example.invalid"


def test_recommended_object_key_does_not_include_business_identifiers() -> None:
    key = build_recommended_object_key(
        company_id="company-uuid",
        source_document_id="source-document-uuid",
        extension=".pdf",
    )

    assert key.startswith("companies/company-uuid/source-documents/source-document-uuid/original/")
    assert key.endswith(".pdf")
    assert "Acme SRL" not in key
    assert "juan@example.com" not in key
    assert "factura-a.pdf" not in key
