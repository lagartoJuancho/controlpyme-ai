import type {
  DocumentProcessingStatus,
  DocumentStorageStatus,
  EvidenceTypeHint,
  ExtractionConflict,
  ExtractionResult,
  ExtractionWarning,
  ReviewReason,
  ReviewRecommendationLevel,
  ReviewRejectionReason,
} from "@controlpyme/shared";

import type { SourceChannel } from "../upload/history";

export type SourceDocumentEvidenceObject = {
  id: string;
  objectRole: string;
  contentType: string;
  contentLengthBytes: number;
  checksum: string;
  storedAt: string;
};

export type SourceDocumentEvidence = {
  status: DocumentStorageStatus;
  objects: SourceDocumentEvidenceObject[];
  access: {
    available: boolean;
    reason: string;
  };
};

export type SourceDocumentExtractionSummary = {
  documentType: string | null;
  invoiceFiscalType: string | null;
  overallConfidence: number | null;
  fieldCount: number;
};

export type SourceDocumentExtraction = {
  status: string;
  result: ExtractionResult | null;
  summary: SourceDocumentExtractionSummary;
};

export type SourceDocumentReview = {
  status: string;
  recommendationLevel: ReviewRecommendationLevel | null;
  reasons: ReviewReason[];
  blockingReasons: ReviewReason[];
};

export type SourceDocumentReviewCorrectionFieldChange = {
  previousValue: unknown;
  newValue: unknown;
};

export type SourceDocumentReviewCorrection = {
  id: string;
  sourceDocumentId: string;
  correctionVersion: number;
  correctedByUserId: string;
  correctedAt: string;
  correctionReason: string | null;
  schemaVersion: string;
  correctedResult: Record<string, unknown>;
  fieldChanges: Record<string, SourceDocumentReviewCorrectionFieldChange>;
  baseExtractionReference: Record<string, unknown> | null;
  auditEventName: "review_correction_applied";
};

export type SourceDocumentReviewRejection = {
  rejectionId: string;
  sourceDocumentId: string;
  previousProcessingStatus: DocumentProcessingStatus;
  newProcessingStatus: "rejected";
  rejectedByUserId: string;
  rejectedAt: string;
  rejectionReason: ReviewRejectionReason;
  rejectionNote: string | null;
  auditEventName: "review_decision_rejected";
};

export type SourceDocumentDetail = {
  id: string;
  sourceChannel: SourceChannel;
  originalFilename: string;
  contentType: string;
  fileSizeBytes: number;
  evidenceTypeHint: EvidenceTypeHint;
  processingStatus: DocumentProcessingStatus;
  storageStatus: DocumentStorageStatus;
  receivedAt: string;
  uploadedByUserId: string;
  evidence: SourceDocumentEvidence;
  extraction: SourceDocumentExtraction;
  reviewCorrection: SourceDocumentReviewCorrection | null;
  reviewRejection: SourceDocumentReviewRejection | null;
  review: SourceDocumentReview;
  warnings: ExtractionWarning[];
  conflicts: ExtractionConflict[];
  missingFields: string[];
};

export type SourceDocumentDetailResult =
  | {
      detail: SourceDocumentDetail;
      status: "loaded";
    }
  | {
      detail: null;
      status: "not_configured" | "not_found" | "unavailable";
    };

export function getApiBaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? null;
}

export async function getSourceDocumentDetail(
  sourceDocumentId: string,
): Promise<SourceDocumentDetailResult> {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    return {
      detail: null,
      status: "not_configured",
    };
  }

  try {
    const response = await fetch(`${apiBaseUrl}/source-documents/${sourceDocumentId}/detail`, {
      cache: "no-store",
    });

    if (response.status === 404) {
      return {
        detail: null,
        status: "not_found",
      };
    }

    if (!response.ok) {
      return {
        detail: null,
        status: "unavailable",
      };
    }

    return {
      detail: (await response.json()) as SourceDocumentDetail,
      status: "loaded",
    };
  } catch {
    return {
      detail: null,
      status: "unavailable",
    };
  }
}
