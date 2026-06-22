import json
from pathlib import Path

from controlpyme_api.models.enums import ProcessingStatus, StorageStatus


def test_api_document_status_enums_match_shared_contract() -> None:
    repository_root = Path(__file__).resolve().parents[3]
    shared_statuses_path = repository_root / "packages/shared/src/document-statuses.json"
    shared_statuses = json.loads(shared_statuses_path.read_text(encoding="utf-8"))

    assert [status.value for status in ProcessingStatus] == shared_statuses["processingStatuses"]
    assert [status.value for status in StorageStatus] == shared_statuses["storageStatuses"]
