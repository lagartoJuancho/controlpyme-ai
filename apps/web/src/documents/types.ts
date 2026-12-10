export type DocumentRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export type DocumentSession =
  { status: "hidden" } | { status: "ready"; role: DocumentRole; csrfToken: string };

export type DocumentClassification = "invoice" | "transfer_receipt" | "ticket";

export type DocumentSubjectType =
  "sale" | "expense" | "collection" | "payment" | "commission_payment";

export type DocumentRow = {
  documentId: string;
  originalFilename: string;
  classification: DocumentClassification;
  detectedMediaType: string;
  byteSize: string;
  linkStatus: "unlinked" | "linked";
  actorUserId: string;
  receivedAt: string;
  duplicateOfDocumentId: string | null;
  reviewItemId: string | null;
  reviewStatus: "pending" | "linked" | "discarded" | null;
};

export type PendingReview = {
  reviewItemId: string;
  documentId: string;
  source: "human_upload" | "ai_proposal";
  classification: DocumentClassification;
  originalFilename: string;
  sha256: string;
  byteSize: string;
  duplicateOfDocumentId: string | null;
};

export type UploadInput = {
  documentId: string;
  blobId: string;
  idempotencyKey: string;
  filename: string;
  mediaType: string;
  file: File;
  classification: DocumentClassification;
  subjectType?: DocumentSubjectType;
  subjectId?: string;
};

export type LinkInput = {
  idempotencyKey: string;
  linkId: string;
  subjectType: DocumentSubjectType;
  subjectId: string;
};

export type MovementKind = "sale_proposal" | "sale" | "expense" | "collection" | "payment";

export type MovementInput = {
  idempotencyKey: string;
  kind: MovementKind;
  linkId?: string;
  subjectId: string;
  customerPartyId?: string;
  sellerPartyId?: string;
  supplierPartyId?: string;
  financialAccountId?: string;
  description?: string;
  operationDate?: string;
  dueDate?: string;
  expectedDate?: string;
  amountMinor?: string;
  invoiceKind?: "A" | "C";
  netAmountMinor?: string;
  vatAmountMinor?: string;
};
