from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol


class StorageObjectNotFoundError(RuntimeError):
    pass


@dataclass(frozen=True)
class StorageObjectReference:
    provider: str
    bucket: str
    key: str


@dataclass(frozen=True)
class PutObjectRequest:
    key: str
    content: bytes
    content_type: str
    content_length: int
    metadata: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class StoredObject:
    reference: StorageObjectReference
    content_type: str
    content_length: int
    checksum: str
    etag: str
    created_at: datetime
    metadata: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class StoredObjectMetadata:
    reference: StorageObjectReference
    content_type: str
    content_length: int
    checksum: str
    etag: str
    created_at: datetime
    metadata: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class ControlledAccessReference:
    reference: StorageObjectReference
    access_url: str
    method: str
    expires_at: datetime


class StorageProvider(Protocol):
    def put_object(self, request: PutObjectRequest) -> StoredObject:
        raise NotImplementedError

    def get_object_metadata(self, reference: StorageObjectReference) -> StoredObjectMetadata:
        raise NotImplementedError

    def object_exists(self, reference: StorageObjectReference) -> bool:
        raise NotImplementedError

    def create_access_reference(
        self,
        reference: StorageObjectReference,
        expires_in_seconds: int,
    ) -> ControlledAccessReference:
        raise NotImplementedError
