from dataclasses import dataclass, field
from enum import StrEnum
from typing import Protocol
from uuid import UUID

EXTRACTION_RESULT_SCHEMA_VERSION = "extraction_result.v1"

type ExtractionResultPayload = dict[str, object]


class ProviderErrorCode(StrEnum):
    UNSUPPORTED_CONTENT_TYPE = "unsupported_content_type"
    INVALID_INPUT = "invalid_input"
    PROVIDER_TIMEOUT = "provider_timeout"
    PROVIDER_RATE_LIMITED = "provider_rate_limited"
    PROVIDER_UNAVAILABLE = "provider_unavailable"
    MALFORMED_PROVIDER_RESPONSE = "malformed_provider_response"
    CONFIGURATION_ERROR = "configuration_error"
    PROVIDER_INTERNAL_ERROR = "provider_internal_error"


class ProviderResultStatus(StrEnum):
    SUCCESS = "success"
    ERROR = "error"


@dataclass(frozen=True)
class ProviderMetadata:
    provider_name: str
    model_name: str
    prompt_version: str | None = None
    adapter_version: str | None = None
    started_at: str | None = None
    completed_at: str | None = None


@dataclass(frozen=True)
class ExtractionEvidenceInput:
    source_document_id: UUID
    source_document_object_id: UUID | None
    original_filename: str
    content_type: str
    file_size_bytes: int
    evidence_type_hint: str
    content: bytes | None = None


@dataclass(frozen=True)
class DocumentUnderstandingRequest:
    evidence: ExtractionEvidenceInput
    provider_metadata: ProviderMetadata


@dataclass(frozen=True)
class DocumentUnderstandingBlock:
    text: str
    block_type: str = "text"
    page_number: int | None = None


@dataclass(frozen=True)
class DocumentUnderstandingPage:
    page_number: int
    text: str
    blocks: list[DocumentUnderstandingBlock] = field(default_factory=list)


@dataclass(frozen=True)
class DocumentUnderstandingOutput:
    pages: list[DocumentUnderstandingPage]
    text: str
    warnings: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ProviderError:
    code: ProviderErrorCode
    message: str
    retryable: bool
    source_document_id: UUID | None = None
    source_document_object_id: UUID | None = None


@dataclass(frozen=True)
class DocumentUnderstandingProviderResult:
    status: ProviderResultStatus
    provider_metadata: ProviderMetadata
    source_document_id: UUID | None
    source_document_object_id: UUID | None
    output: DocumentUnderstandingOutput | None = None
    error: ProviderError | None = None


@dataclass(frozen=True)
class StructuredExtractionRequest:
    evidence: ExtractionEvidenceInput
    provider_metadata: ProviderMetadata
    understanding: DocumentUnderstandingOutput | None = None


@dataclass(frozen=True)
class StructuredExtractionProviderResult:
    status: ProviderResultStatus
    provider_metadata: ProviderMetadata
    source_document_id: UUID | None
    source_document_object_id: UUID | None
    schema_version: str = EXTRACTION_RESULT_SCHEMA_VERSION
    extraction_result: ExtractionResultPayload | None = None
    error: ProviderError | None = None


class DocumentUnderstandingProvider(Protocol):
    def analyze_document(
        self,
        request: DocumentUnderstandingRequest,
    ) -> DocumentUnderstandingProviderResult:
        raise NotImplementedError


class StructuredExtractionProvider(Protocol):
    def extract_structured_data(
        self,
        request: StructuredExtractionRequest,
    ) -> StructuredExtractionProviderResult:
        raise NotImplementedError
