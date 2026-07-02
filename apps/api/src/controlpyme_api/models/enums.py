from enum import StrEnum


def enum_values(enum_type: type[StrEnum]) -> list[str]:
    return [member.value for member in enum_type]


class CompanyStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class MembershipRole(StrEnum):
    OWNER = "owner"
    ADMIN = "admin"


class MembershipStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class SourceChannel(StrEnum):
    MANUAL_UPLOAD = "manual_upload"
    WHATSAPP = "whatsapp"


class EvidenceTypeHint(StrEnum):
    INVOICE = "invoice"
    TICKET = "ticket"
    BANK_STATEMENT = "bank_statement"
    RECEIPT = "receipt"
    UNKNOWN = "unknown"


class ProcessingStatus(StrEnum):
    UPLOADED = "uploaded"
    STORED = "stored"
    PROCESSING = "processing"
    PROCESSED = "processed"
    REVIEW_RECOMMENDED = "review_recommended"
    REVIEW_REQUIRED = "review_required"
    FAILED = "failed"
    REJECTED = "rejected"


class StorageStatus(StrEnum):
    NOT_STORED = "not_stored"
    PENDING = "pending"
    STORED = "stored"
    FAILED = "failed"


class ExtractionStatus(StrEnum):
    SUCCEEDED = "succeeded"
    PARTIAL = "partial"
    FAILED = "failed"
