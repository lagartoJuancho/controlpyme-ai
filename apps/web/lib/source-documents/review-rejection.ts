import type { DocumentProcessingStatus, ReviewRejectionReason } from "@controlpyme/shared";

import { normalizeApiBaseUrl } from "./evidence-access";
import type { SourceDocumentReviewRejection } from "./detail";

export type RejectReviewResult =
  | {
      rejection: SourceDocumentReviewRejection;
      status: "rejected";
    }
  | {
      rejection: null;
      status:
        | "already_confirmed"
        | "invalid_status"
        | "not_configured"
        | "not_found"
        | "request_failed"
        | "network_error";
    };

export function canRejectReview(processingStatus: DocumentProcessingStatus): boolean {
  return processingStatus === "review_required" || processingStatus === "review_recommended";
}

export function buildRejectReviewEndpoint(apiBaseUrl: string, sourceDocumentId: string): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/source-documents/${sourceDocumentId}/review/reject`;
}

export async function rejectSourceDocumentReview({
  apiBaseUrl,
  fetchDocument = fetch,
  rejectionNote = null,
  rejectionReason,
  sourceDocumentId,
}: {
  apiBaseUrl: string | null;
  fetchDocument?: typeof fetch;
  rejectionNote?: string | null;
  rejectionReason: ReviewRejectionReason;
  sourceDocumentId: string;
}): Promise<RejectReviewResult> {
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
  if (!normalizedApiBaseUrl) {
    return {
      rejection: null,
      status: "not_configured",
    };
  }

  try {
    const response = await fetchDocument(
      buildRejectReviewEndpoint(normalizedApiBaseUrl, sourceDocumentId),
      {
        body: JSON.stringify({ rejectionReason, rejectionNote }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      },
    );

    if (response.status === 404) {
      return {
        rejection: null,
        status: "not_found",
      };
    }

    if (response.status === 409) {
      const body = await response.json().catch(() => null) as { detail?: { code?: string } } | null;
      return {
        rejection: null,
        status: body?.detail?.code === "document_already_confirmed"
          ? "already_confirmed"
          : "invalid_status",
      };
    }

    if (!response.ok) {
      return {
        rejection: null,
        status: "request_failed",
      };
    }

    return {
      rejection: (await response.json()) as SourceDocumentReviewRejection,
      status: "rejected",
    };
  } catch {
    return {
      rejection: null,
      status: "network_error",
    };
  }
}
