from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from hashlib import sha256

from controlpyme_api.storage.provider import (
    ControlledAccessReference,
    PutObjectRequest,
    StorageObjectNotFoundError,
    StorageObjectReference,
    StorageProvider,
    StoredObject,
    StoredObjectMetadata,
)


@dataclass(frozen=True)
class InMemoryStoredObject:
    content: bytes
    stored_object: StoredObject


class InMemoryStorageProvider(StorageProvider):
    provider_name = "memory"

    def __init__(self, bucket_name: str = "controlpyme-local-evidence") -> None:
        self.bucket_name = bucket_name
        self._objects: dict[str, InMemoryStoredObject] = {}

    def put_object(self, request: PutObjectRequest) -> StoredObject:
        checksum = sha256(request.content).hexdigest()
        stored_object = StoredObject(
            reference=StorageObjectReference(
                provider=self.provider_name,
                bucket=self.bucket_name,
                key=request.key,
            ),
            content_type=request.content_type,
            content_length=request.content_length,
            checksum=checksum,
            etag=checksum,
            created_at=datetime.now(UTC),
            metadata=dict(request.metadata),
        )
        self._objects[request.key] = InMemoryStoredObject(
            content=request.content,
            stored_object=stored_object,
        )
        return stored_object

    def get_object_metadata(self, reference: StorageObjectReference) -> StoredObjectMetadata:
        stored_object = self._get_stored_object(reference)
        return StoredObjectMetadata(
            reference=stored_object.reference,
            content_type=stored_object.content_type,
            content_length=stored_object.content_length,
            checksum=stored_object.checksum,
            etag=stored_object.etag,
            created_at=stored_object.created_at,
            metadata=dict(stored_object.metadata),
        )

    def object_exists(self, reference: StorageObjectReference) -> bool:
        return self._reference_matches_provider(reference) and reference.key in self._objects

    def create_access_reference(
        self,
        reference: StorageObjectReference,
        expires_in_seconds: int,
    ) -> ControlledAccessReference:
        self._get_stored_object(reference)
        return ControlledAccessReference(
            reference=reference,
            access_url=f"memory://{reference.bucket}/{reference.key}",
            method="GET",
            expires_at=datetime.now(UTC) + timedelta(seconds=expires_in_seconds),
        )

    def _get_stored_object(self, reference: StorageObjectReference) -> StoredObject:
        if not self._reference_matches_provider(reference):
            raise StorageObjectNotFoundError("storage_object_not_found")

        in_memory_object = self._objects.get(reference.key)
        if in_memory_object is None:
            raise StorageObjectNotFoundError("storage_object_not_found")

        return in_memory_object.stored_object

    def _reference_matches_provider(self, reference: StorageObjectReference) -> bool:
        return reference.provider == self.provider_name and reference.bucket == self.bucket_name
