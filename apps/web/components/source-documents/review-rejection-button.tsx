"use client";

import {
  reviewRejectionReasonLabels,
  reviewRejectionReasons,
  type ReviewRejectionReason,
} from "@controlpyme/shared";
import { useRouter } from "next/navigation";
import React, { useState } from "react";

import type { SourceDocumentDetail } from "../../lib/source-documents/detail";
import {
  canRejectReview,
  rejectSourceDocumentReview,
  type RejectReviewResult,
} from "../../lib/source-documents/review-rejection";

type ReviewRejectionButtonProps = {
  apiBaseUrl: string | null;
  detail: SourceDocumentDetail;
};

type ReviewRejectionButtonViewProps = {
  isRejecting: boolean;
  message: string | null;
  onRejectReview: (formData: FormData) => void;
};

type RunReviewRejectionActionOptions = {
  apiBaseUrl: string | null;
  rejectReview: typeof rejectSourceDocumentReview;
  refreshDocumentView: () => void;
  setIsRejecting: (isRejecting: boolean) => void;
  setMessage: (message: string | null) => void;
  sourceDocumentId: string;
  formData: FormData;
};

function messageForRejectReviewResult(status: RejectReviewResult["status"]): string {
  if (status === "rejected") {
    return "Document rejected. It will not create financial movements.";
  }

  if (status === "not_configured") {
    return "Review rejection API is not configured in this environment.";
  }

  if (status === "not_found") {
    return "Document was not found for the active company.";
  }

  if (status === "already_confirmed") {
    return "This document was already confirmed and cannot be rejected.";
  }

  if (status === "invalid_status") {
    return "This document can no longer be rejected from its current status.";
  }

  if (status === "network_error") {
    return "Review rejection request failed.";
  }

  return "Review rejection is temporarily unavailable.";
}

export async function runReviewRejectionAction({
  apiBaseUrl,
  formData,
  refreshDocumentView,
  rejectReview,
  setIsRejecting,
  setMessage,
  sourceDocumentId,
}: RunReviewRejectionActionOptions): Promise<void> {
  const rejectionReason = formData.get("rejectionReason");
  if (!rejectionReason) {
    setMessage("Select a rejection reason before rejecting the document.");
    return;
  }

  setIsRejecting(true);
  setMessage(null);

  try {
    const rejectionNote = formData.get("rejectionNote");
    const result = await rejectReview({
      apiBaseUrl,
      rejectionNote: typeof rejectionNote === "string" ? rejectionNote : null,
      rejectionReason: rejectionReason as ReviewRejectionReason,
      sourceDocumentId,
    });
    setMessage(messageForRejectReviewResult(result.status));

    if (result.status === "rejected") {
      refreshDocumentView();
    }
  } finally {
    setIsRejecting(false);
  }
}

export function ReviewRejectionButton({ apiBaseUrl, detail }: ReviewRejectionButtonProps) {
  const router = useRouter();
  const [isRejecting, setIsRejecting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!canRejectReview(detail.processingStatus)) {
    return null;
  }

  async function handleRejectReview(formData: FormData) {
    await runReviewRejectionAction({
      apiBaseUrl,
      formData,
      refreshDocumentView: () => router.refresh(),
      rejectReview: rejectSourceDocumentReview,
      setIsRejecting,
      setMessage,
      sourceDocumentId: detail.id,
    });
  }

  return (
    <ReviewRejectionButtonView
      isRejecting={isRejecting}
      message={message}
      onRejectReview={handleRejectReview}
    />
  );
}

export function ReviewRejectionButtonView({
  isRejecting,
  message,
  onRejectReview,
}: ReviewRejectionButtonViewProps) {
  return (
    <section
      aria-labelledby="review-rejection-title"
      style={{
        background: "#fff7ed",
        border: "1px solid #fed7aa",
        borderRadius: "16px",
        display: "grid",
        gap: "12px",
        maxWidth: "920px",
        padding: "20px",
      }}
    >
      <div>
        <h2 id="review-rejection-title" style={{ fontSize: "1.1rem", margin: 0 }}>
          Reject document
        </h2>
        <p style={{ color: "#9a3412", margin: "8px 0 0" }}>
          Rejected documents do not create financial movements and remain traceable to evidence.
        </p>
      </div>

      <form action={onRejectReview} style={{ display: "grid", gap: "12px" }}>
        <label style={{ display: "grid", gap: "6px" }}>
          Rejection reason
          <select defaultValue="" disabled={isRejecting} name="rejectionReason" required>
            <option value="" disabled>
              Select a reason
            </option>
            {reviewRejectionReasons.map((reason) => (
              <option key={reason} value={reason}>
                {reviewRejectionReasonLabels[reason]}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "grid", gap: "6px" }}>
          Rejection note
          <textarea
            disabled={isRejecting}
            maxLength={512}
            name="rejectionNote"
            placeholder="Optional reviewer note"
            rows={3}
          />
        </label>

        <p style={{ color: "#9a3412", margin: 0 }}>
          This is a terminal review decision. The document will stay available for secure evidence
          access.
        </p>

        <button disabled={isRejecting} type="submit">
          {isRejecting ? "Rejecting document..." : "Reject document"}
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
