import type { DocumentType, InvoiceFiscalType } from "./document-types.ts";

export type ExtractionSchemaVersion = "extraction_result.v1";
export type ExtractionConfidence = number;

export const extractionSchemaVersion: ExtractionSchemaVersion = "extraction_result.v1";

export type ExtractedScalarValue = string | number | boolean | null;

export type ExtractedFieldStatus =
  | "extracted"
  | "missing"
  | "conflicting"
  | "unsupported"
  | "unknown";

export type ExtractionWarningSeverity = "info" | "warning" | "blocking";

export type ExtractionBoundingBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ExtractionEvidenceRef = {
  sourceDocumentId: string;
  objectId: string;
  objectRole: string;
  pageNumber?: number | null;
  boundingBox?: ExtractionBoundingBox | null;
};

export type ExtractedFieldCandidate = {
  value: ExtractedScalarValue;
  normalizedValue?: ExtractedScalarValue;
  confidence: ExtractionConfidence | null;
  reason?: string | null;
  sourceEvidenceRefs?: ExtractionEvidenceRef[];
};

export type ExtractedField = {
  key: string;
  value: ExtractedScalarValue;
  normalizedValue?: ExtractedScalarValue;
  confidence: ExtractionConfidence | null;
  status: ExtractedFieldStatus;
  candidates?: ExtractedFieldCandidate[];
  sourceEvidenceRefs?: ExtractionEvidenceRef[];
};

export type ExtractionWarning = {
  code: string;
  message: string;
  fieldKey?: string | null;
  severity: ExtractionWarningSeverity;
};

export type ExtractionConflict = {
  fieldKey: string;
  message: string;
  candidates: ExtractedFieldCandidate[];
};

export type ExtractionProviderMetadata = {
  providerName: string;
  modelName: string;
  promptVersion?: string | null;
  adapterVersion?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
};

export type ExtractionRawOutputReference = {
  objectId?: string | null;
  storageProvider?: string | null;
  contentType?: string | null;
  checksum?: string | null;
  capturedAt?: string | null;
};

export type ExtractionResult = {
  schemaVersion: ExtractionSchemaVersion;
  sourceDocumentId: string;
  sourceEvidence: ExtractionEvidenceRef;
  documentType: DocumentType | null;
  invoiceFiscalType?: InvoiceFiscalType | null;
  overallConfidence: ExtractionConfidence | null;
  fields: ExtractedField[];
  warnings: ExtractionWarning[];
  conflicts: ExtractionConflict[];
  missingFields: string[];
  provider: ExtractionProviderMetadata;
  rawOutputReference?: ExtractionRawOutputReference | null;
  extractedAt: string;
};

