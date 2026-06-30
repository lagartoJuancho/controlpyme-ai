import type { DocumentProcessingStatus } from "@controlpyme/shared";

import { normalizeApiBaseUrl } from "./evidence-access";
import type { SourceDocumentReviewCorrection } from "./detail";

export type ReviewCorrectionFields = {
  documentType: string | null;
  invoiceFiscalType: string | null;
  invoiceNumber: string | null;
  documentDate: string | null;
  counterpartyName: string | null;
  counterpartyTaxId: string | null;
  totalAmount: number | null;
  currency: string | null;
};

export type SaveReviewCorrectionResult =
  | {
      correction: SourceDocumentReviewCorrection;
      status: "saved";
    }
  | {
      correction: null;
      status: "invalid_status" | "not_configured" | "not_found" | "request_failed" | "network_error";
    };

export function canCorrectReview(processingStatus: DocumentProcessingStatus): boolean {
  return processingStatus === "review_required" || processingStatus === "review_recommended";
}

export function buildReviewCorrectionEndpoint(apiBaseUrl: string, sourceDocumentId: string): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/source-documents/${sourceDocumentId}/review/corrections`;
}

function normalizeOptionalText(value: string): string | null {
  const normalizedValue = value.trim();
  return normalizedValue || null;
}

export function buildReviewCorrectionFieldsFromFormData(formData: FormData): ReviewCorrectionFields {
  const totalAmountText = normalizeOptionalText(String(formData.get("totalAmount") ?? ""));
  return {
    documentType: normalizeOptionalText(String(formData.get("documentType") ?? "")),
    invoiceFiscalType: normalizeOptionalText(String(formData.get("invoiceFiscalType") ?? "")),
    invoiceNumber: normalizeOptionalText(String(formData.get("invoiceNumber") ?? "")),
    documentDate: normalizeOptionalText(String(formData.get("documentDate") ?? "")),
    counterpartyName: normalizeOptionalText(String(formData.get("counterpartyName") ?? "")),
    counterpartyTaxId: normalizeOptionalText(String(formData.get("counterpartyTaxId") ?? "")),
    totalAmount: totalAmountText ? Number(totalAmountText) : null,
    currency: normalizeOptionalText(String(formData.get("currency") ?? ""))?.toUpperCase() ?? null,
  };
}

export async function saveSourceDocumentReviewCorrection({
  apiBaseUrl,
  correctionReason = null,
  fetchDocument = fetch,
  fields,
  sourceDocumentId,
}: {
  apiBaseUrl: string | null;
  correctionReason?: string | null;
  fetchDocument?: typeof fetch;
  fields: ReviewCorrectionFields;
  sourceDocumentId: string;
}): Promise<SaveReviewCorrectionResult> {
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
  if (!normalizedApiBaseUrl) {
    return {
      correction: null,
      status: "not_configured",
    };
  }

  try {
    const response = await fetchDocument(
      buildReviewCorrectionEndpoint(normalizedApiBaseUrl, sourceDocumentId),
      {
        body: JSON.stringify({ correctionReason, fields }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      },
    );

    if (response.status === 404) {
      return {
        correction: null,
        status: "not_found",
      };
    }

    if (response.status === 409) {
      return {
        correction: null,
        status: "invalid_status",
      };
    }

    if (!response.ok) {
      return {
        correction: null,
        status: "request_failed",
      };
    }

    return {
      correction: (await response.json()) as SourceDocumentReviewCorrection,
      status: "saved",
    };
  } catch {
    return {
      correction: null,
      status: "network_error",
    };
  }
}
