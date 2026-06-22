from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from controlpyme_api.models.enums import (
    EvidenceTypeHint,
    ProcessingStatus,
    SourceChannel,
    StorageStatus,
)


class ManualUploadSourceDocumentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    original_filename: str = Field(min_length=1, max_length=512)
    content_type: str = Field(min_length=1, max_length=255)
    file_size_bytes: int = Field(ge=0)
    evidence_type_hint: EvidenceTypeHint

    @field_validator("original_filename", "content_type")
    @classmethod
    def reject_blank_strings(cls, value: str) -> str:
        stripped_value = value.strip()
        if not stripped_value:
            raise ValueError("must not be blank")
        return stripped_value


class SourceDocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    company_id: UUID
    uploaded_by_user_id: UUID
    source_channel: SourceChannel
    original_filename: str
    content_type: str
    file_size_bytes: int
    evidence_type_hint: EvidenceTypeHint
    processing_status: ProcessingStatus
    storage_status: StorageStatus
    received_at: datetime
