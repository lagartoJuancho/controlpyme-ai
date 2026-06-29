"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { useState } from "react";

import {
  canConfirmReview,
  confirmSourceDocumentReview,
} from "../../lib/source-documents/review-confirmation";
import type { ConfirmReviewResult } from "../../lib/source-documents/review-confirmation";
import type { SourceDocumentDetail } from "../../lib/source-documents/detail";

type ReviewConfirmationButtonProps = {
  apiBaseUrl: string | null;
  detail: SourceDocumentDetail;
};

type ReviewConfirmationButtonViewProps = {
  isConfirming: boolean;
  message: string | null;
  onConfirmReview: () => void;
};

type RunReviewConfirmationActionOptions = {
  apiBaseUrl: string | null;
  confirmReview: typeof confirmSourceDocumentReview;
  refreshDocumentView: () => void;
  setIsConfirming: (isConfirming: boolean) => void;
  setMessage: (message: string | null) => void;
  sourceDocumentId: string;
};

function messageForConfirmReviewResult(status: ConfirmReviewResult["status"]): string {
  if (status === "confirmed") {
    return "Review confirmed. The document is now processed for future movement creation; no financial movement was created.";
  }

  if (status === "not_configured") {
    return "Review confirmation API is not configured in this environment.";
  }

  if (status === "not_found") {
    return "Document was not found for the active company.";
  }

  if (status === "invalid_status") {
    return "This document can no longer be confirmed from its current status.";
  }

  if (status === "network_error") {
    return "Review confirmation request failed.";
  }

  return "Review confirmation is temporarily unavailable.";
}

export async function runReviewConfirmationAction({
  apiBaseUrl,
  confirmReview,
  refreshDocumentView,
  setIsConfirming,
  setMessage,
  sourceDocumentId,
}: RunReviewConfirmationActionOptions): Promise<void> {
  setIsConfirming(true);
  setMessage(null);

  try {
    const result = await confirmReview({
      apiBaseUrl,
      confirmationNote: null,
      sourceDocumentId,
    });
    setMessage(messageForConfirmReviewResult(result.status));

    if (result.status === "confirmed") {
      refreshDocumentView();
    }
  } finally {
    setIsConfirming(false);
  }
}

export function ReviewConfirmationButton({ apiBaseUrl, detail }: ReviewConfirmationButtonProps) {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!canConfirmReview(detail.processingStatus)) {
    return null;
  }

  async function handleConfirmReview() {
    await runReviewConfirmationAction({
      apiBaseUrl,
      confirmReview: confirmSourceDocumentReview,
      refreshDocumentView: () => router.refresh(),
      setIsConfirming,
      setMessage,
      sourceDocumentId: detail.id,
    });
  }

  return (
    <ReviewConfirmationButtonView
      isConfirming={isConfirming}
      message={message}
      onConfirmReview={handleConfirmReview}
    />
  );
}

export function ReviewConfirmationButtonView({
  isConfirming,
  message,
  onConfirmReview,
}: ReviewConfirmationButtonViewProps) {
  return (
    <section
      aria-labelledby="review-confirmation-title"
      style={{
        background: "#ecfdf5",
        border: "1px solid #bbf7d0",
        borderRadius: "16px",
        display: "grid",
        gap: "12px",
        maxWidth: "920px",
        padding: "20px",
      }}
    >
      <div>
        <h2 id="review-confirmation-title" style={{ fontSize: "1.1rem", margin: 0 }}>
          Confirm review
        </h2>
        <p style={{ color: "#166534", margin: "8px 0 0" }}>
          This confirms the current review decision and marks the document as processed. It does
          not create a financial movement.
        </p>
      </div>

      <button disabled={isConfirming} onClick={onConfirmReview} type="button">
        {isConfirming ? "Confirming review..." : "Confirm review"}
      </button>

      {message ? (
        <p aria-live="polite" style={{ color: "#166534", margin: 0 }}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
