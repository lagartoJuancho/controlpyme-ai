import type { DocumentProcessingStatus } from "@controlpyme/shared";

import { normalizeApiBaseUrl } from "./evidence-access";

export type SourceDocumentReviewDecision = {
  id: string;
  sourceDocumentId: string;
  decisionType: "confirm";
  previousProcessingStatus: DocumentProcessingStatus;
  newProcessingStatus: "processed";
  decidedByUserId: string;
  decidedAt: string;
  confirmationNote: string | null;
  auditEventName: "review_decision_confirmed";
};

export type ConfirmReviewResult =
  | {
      decision: SourceDocumentReviewDecision;
      status: "confirmed";
    }
  | {
      decision: null;
      status: "invalid_status" | "not_configured" | "not_found" | "request_failed" | "network_error";
    };

export function canConfirmReview(processingStatus: DocumentProcessingStatus): boolean {
  return processingStatus === "review_required" || processingStatus === "review_recommended";
}

export function buildConfirmReviewEndpoint(apiBaseUrl: string, sourceDocumentId: string): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/source-documents/${sourceDocumentId}/review/confirm`;
}

export async function confirmSourceDocumentReview({
  apiBaseUrl,
  confirmationNote = null,
  fetchDocument = fetch,
  sourceDocumentId,
}: {
  apiBaseUrl: string | null;
  confirmationNote?: string | null;
  fetchDocument?: typeof fetch;
  sourceDocumentId: string;
}): Promise<ConfirmReviewResult> {
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
  if (!normalizedApiBaseUrl) {
    return {
      decision: null,
      status: "not_configured",
    };
  }

  try {
    const response = await fetchDocument(
      buildConfirmReviewEndpoint(normalizedApiBaseUrl, sourceDocumentId),
      {
        body: JSON.stringify({ confirmationNote }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      },
    );

    if (response.status === 404) {
      return {
        decision: null,
        status: "not_found",
      };
    }

    if (response.status === 409) {
      return {
        decision: null,
        status: "invalid_status",
      };
    }

    if (!response.ok) {
      return {
        decision: null,
        status: "request_failed",
      };
    }

    return {
      decision: (await response.json()) as SourceDocumentReviewDecision,
      status: "confirmed",
    };
  } catch {
    return {
      decision: null,
      status: "network_error",
    };
  }
}
