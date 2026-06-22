import sharedDocumentStatuses from "./document-statuses.json" with { type: "json" };

type SharedDocumentStatuses = {
  processingStatuses: readonly [
    "uploaded",
    "stored",
    "processing",
    "processed",
    "review_recommended",
    "review_required",
    "failed",
    "rejected",
  ];
  storageStatuses: readonly ["not_stored", "pending", "stored", "failed"];
};

const typedDocumentStatuses = sharedDocumentStatuses as unknown as SharedDocumentStatuses;

export const documentProcessingStatuses = typedDocumentStatuses.processingStatuses;
export type DocumentProcessingStatus = (typeof documentProcessingStatuses)[number];

export const documentStorageStatuses = typedDocumentStatuses.storageStatuses;
export type DocumentStorageStatus = (typeof documentStorageStatuses)[number];

export const documentProcessingStatusLabels = {
  uploaded: "Uploaded",
  stored: "Stored",
  processing: "Processing",
  processed: "Processed",
  review_recommended: "Review recommended",
  review_required: "Review required",
  failed: "Failed",
  rejected: "Rejected",
} satisfies Record<DocumentProcessingStatus, string>;

export const documentStorageStatusLabels = {
  not_stored: "Not stored",
  pending: "Pending",
  stored: "Stored",
  failed: "Failed",
} satisfies Record<DocumentStorageStatus, string>;
