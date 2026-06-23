from dataclasses import dataclass
from enum import StrEnum

from controlpyme_api.config.settings import Settings
from controlpyme_api.storage.in_memory import InMemoryStorageProvider
from controlpyme_api.storage.provider import StorageProvider


class StorageProviderName(StrEnum):
    MEMORY = "memory"
    S3_COMPATIBLE = "s3_compatible"


@dataclass(frozen=True)
class S3CompatibleStorageConfig:
    account_id: str
    bucket_name: str
    access_key_id: str
    secret_access_key: str
    s3_endpoint: str


@dataclass(frozen=True)
class StorageConfig:
    provider: StorageProviderName
    access_url_ttl_seconds: int
    s3_compatible: S3CompatibleStorageConfig


def build_storage_config(settings: Settings) -> StorageConfig:
    return StorageConfig(
        provider=StorageProviderName(settings.storage_provider),
        access_url_ttl_seconds=settings.storage_access_url_ttl_seconds,
        s3_compatible=S3CompatibleStorageConfig(
            account_id=settings.r2_account_id,
            bucket_name=settings.r2_bucket_name,
            access_key_id=settings.r2_access_key_id,
            secret_access_key=settings.r2_secret_access_key,
            s3_endpoint=settings.r2_s3_endpoint,
        ),
    )


def create_storage_provider(config: StorageConfig) -> StorageProvider:
    if config.provider == StorageProviderName.MEMORY:
        return InMemoryStorageProvider()

    raise NotImplementedError("s3_compatible_storage_provider_not_implemented")
