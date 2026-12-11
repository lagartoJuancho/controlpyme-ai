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

export type ExtractedFields = {
  voucherType: string | null;
  pointOfSale: string | null;
  voucherNumber: string | null;
  issueDate: string | null;
  issuerName: string | null;
  issuerCuit: string | null;
  recipientName: string | null;
  recipientCuit: string | null;
  currency: "ARS" | null;
  netAmountMinor: string | null;
  vatAmountMinor: string | null;
  totalAmountMinor: string | null;
  cae: string | null;
  caeDueDate: string | null;
  concept: string | null;
  direction: "issued" | "received" | null;
};

export type ExtractionConflict =
  | { code: "ambiguous_party" }
  | {
      code: "net_vat_total_mismatch";
      netAmountMinor: string;
      vatAmountMinor: string;
      totalAmountMinor: string;
    };

export type ReviewExtraction = {
  extractorKind: "afip_pdf_local" | "openai_compatible";
  modelName: string | null;
  documentKind: "invoice" | "transfer" | "receipt" | "unknown";
  status: "succeeded" | "skipped" | "failed";
  errorCode: string | null;
  suggestedPartyId: string | null;
  fields: ExtractedFields;
  conflicts: ExtractionConflict[];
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
  processingStatus: "received" | "processing" | "processed" | "failed";
  extraction: ReviewExtraction | null;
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
