"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { useState } from "react";

import type { SourceDocumentDetail } from "../../lib/source-documents/detail";
import {
  buildReviewCorrectionFieldsFromFormData,
  canCorrectReview,
  saveSourceDocumentReviewCorrection,
} from "../../lib/source-documents/review-corrections";
import type {
  ReviewCorrectionFields,
  SaveReviewCorrectionResult,
} from "../../lib/source-documents/review-corrections";

type ReviewCorrectionFormProps = {
  apiBaseUrl: string | null;
  detail: SourceDocumentDetail;
};

type ReviewCorrectionFormViewProps = {
  defaultFields: ReviewCorrectionFields;
  extractionStatus: string;
  isSaving: boolean;
  message: string | null;
  onSubmitCorrection: (formData: FormData) => void;
};

type RunReviewCorrectionActionOptions = {
  apiBaseUrl: string | null;
  correctionReason: string | null;
  fields: ReviewCorrectionFields;
  refreshDocumentView: () => void;
  saveCorrection: typeof saveSourceDocumentReviewCorrection;
  setIsSaving: (isSaving: boolean) => void;
  setMessage: (message: string | null) => void;
  sourceDocumentId: string;
};

function messageForSaveReviewCorrectionResult(status: SaveReviewCorrectionResult["status"]): string {
  if (status === "saved") {
    return "Correction saved. Confirm review when ready.";
  }

  if (status === "not_configured") {
    return "Review correction API is not configured in this environment.";
  }

  if (status === "not_found") {
    return "Document was not found for the active company.";
  }

  if (status === "invalid_status") {
    return "This document can no longer receive review corrections from its current status.";
  }

  if (status === "network_error") {
    return "Review correction request failed.";
  }

  return "Review correction is temporarily unavailable.";
}

function textFromRecord(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }
  return null;
}

function numberFromRecord(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return null;
}

export function correctionFieldsFromDetail(detail: SourceDocumentDetail): ReviewCorrectionFields {
  const fields = detail.reviewCorrection?.correctedResult.fields;
  const fieldRecord =
    fields && typeof fields === "object" && !Array.isArray(fields)
      ? (fields as Record<string, unknown>)
      : {};

  return {
    documentType: textFromRecord(fieldRecord.documentType),
    invoiceFiscalType: textFromRecord(fieldRecord.invoiceFiscalType),
    invoiceNumber: textFromRecord(fieldRecord.invoiceNumber),
    documentDate: textFromRecord(fieldRecord.documentDate),
    counterpartyName: textFromRecord(fieldRecord.counterpartyName),
    counterpartyTaxId: textFromRecord(fieldRecord.counterpartyTaxId),
    totalAmount: numberFromRecord(fieldRecord.totalAmount),
    currency: textFromRecord(fieldRecord.currency),
  };
}

export async function runReviewCorrectionAction({
  apiBaseUrl,
  correctionReason,
  fields,
  refreshDocumentView,
  saveCorrection,
  setIsSaving,
  setMessage,
  sourceDocumentId,
}: RunReviewCorrectionActionOptions): Promise<void> {
  setIsSaving(true);
  setMessage(null);

  try {
    const result = await saveCorrection({
      apiBaseUrl,
      correctionReason,
      fields,
      sourceDocumentId,
    });
    setMessage(messageForSaveReviewCorrectionResult(result.status));

    if (result.status === "saved") {
      refreshDocumentView();
    }
  } finally {
    setIsSaving(false);
  }
}

export function ReviewCorrectionForm({ apiBaseUrl, detail }: ReviewCorrectionFormProps) {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!canCorrectReview(detail.processingStatus)) {
    return null;
  }

  function handleSubmitCorrection(formData: FormData) {
    void runReviewCorrectionAction({
      apiBaseUrl,
      correctionReason: String(formData.get("correctionReason") ?? ""),
      fields: buildReviewCorrectionFieldsFromFormData(formData),
      refreshDocumentView: () => router.refresh(),
      saveCorrection: saveSourceDocumentReviewCorrection,
      setIsSaving,
      setMessage,
      sourceDocumentId: detail.id,
    });
  }

  return (
    <ReviewCorrectionFormView
      defaultFields={correctionFieldsFromDetail(detail)}
      extractionStatus={detail.extraction.status}
      isSaving={isSaving}
      message={message}
      onSubmitCorrection={handleSubmitCorrection}
    />
  );
}

export function ReviewCorrectionFormView({
  defaultFields,
  extractionStatus,
  isSaving,
  message,
  onSubmitCorrection,
}: ReviewCorrectionFormViewProps) {
  return (
    <section
      aria-labelledby="review-correction-title"
      style={{
        background: "#fff7ed",
        border: "1px solid #fed7aa",
        borderRadius: "16px",
        display: "grid",
        gap: "16px",
        maxWidth: "920px",
        padding: "20px",
      }}
    >
      <div>
        <h2 id="review-correction-title" style={{ fontSize: "1.1rem", margin: 0 }}>
          Correct extraction fields
        </h2>
        <p style={{ color: "#9a3412", margin: "8px 0 0" }}>
          These corrections are saved as a human review snapshot before confirmation. They do not
          create a financial movement.
        </p>
        {extractionStatus === "not_available" ? (
          <p style={{ color: "#9a3412", fontWeight: 600, margin: "8px 0 0" }}>
            These are manual human corrections. Automatic extraction has not run yet.
          </p>
        ) : null}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmitCorrection(new FormData(event.currentTarget));
        }}
        style={{ display: "grid", gap: "12px" }}
      >
        <label>
          Document type
          <input defaultValue={defaultFields.documentType ?? ""} name="documentType" type="text" />
        </label>
        <label>
          Invoice fiscal type
          <input
            defaultValue={defaultFields.invoiceFiscalType ?? ""}
            name="invoiceFiscalType"
            type="text"
          />
        </label>
        <label>
          Invoice number
          <input defaultValue={defaultFields.invoiceNumber ?? ""} name="invoiceNumber" type="text" />
        </label>
        <label>
          Document date
          <input defaultValue={defaultFields.documentDate ?? ""} name="documentDate" type="date" />
        </label>
        <label>
          Counterparty name
          <input
            defaultValue={defaultFields.counterpartyName ?? ""}
            name="counterpartyName"
            type="text"
          />
        </label>
        <label>
          Counterparty tax ID
          <input
            defaultValue={defaultFields.counterpartyTaxId ?? ""}
            name="counterpartyTaxId"
            type="text"
          />
        </label>
        <label>
          Total amount
          <input
            defaultValue={defaultFields.totalAmount ?? ""}
            name="totalAmount"
            step="0.01"
            type="number"
          />
        </label>
        <label>
          Currency
          <input defaultValue={defaultFields.currency ?? ""} name="currency" type="text" />
        </label>
        <label>
          Correction reason
          <textarea name="correctionReason" />
        </label>

        <button disabled={isSaving} type="submit">
          {isSaving ? "Saving correction..." : "Save correction"}
        </button>
      </form>

      {message ? (
        <p aria-live="polite" style={{ color: "#9a3412", margin: 0 }}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
