import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { RejectReviewResult } from "../../lib/source-documents/review-rejection";
import { ReviewRejectionButtonView, runReviewRejectionAction } from "./review-rejection-button";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";

function buildRejectionFormData({
  note = "Unsupported document.",
  reason = "unsupported_document",
}: {
  note?: string;
  reason?: string;
} = {}): FormData {
  const formData = new FormData();
  if (reason) {
    formData.set("rejectionReason", reason);
  }
  formData.set("rejectionNote", note);
  return formData;
}

function buildActionRecorder(status: RejectReviewResult["status"]) {
  const loadingStates: boolean[] = [];
  const messages: Array<string | null> = [];
  const payloads: Array<{ rejectionNote: string | null; rejectionReason: string }> = [];
  let refreshCount = 0;

  async function runRejectReview({
    rejectionNote = null,
    rejectionReason,
  }: {
    apiBaseUrl: string | null;
    rejectionNote?: string | null;
    rejectionReason: string;
    sourceDocumentId: string;
  }): Promise<RejectReviewResult> {
    payloads.push({ rejectionNote, rejectionReason });
    return {
      rejection: status === "rejected" ? {
        rejectionId: "22222222-2222-4222-8222-222222222222",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
        previousProcessingStatus: "review_required" as const,
        newProcessingStatus: "rejected" as const,
        rejectedByUserId: "33333333-3333-4333-8333-333333333333",
        rejectedAt: "2026-06-23T06:25:00Z",
        rejectionReason: "unsupported_document" as const,
        rejectionNote,
        auditEventName: "review_decision_rejected" as const,
      } : null,
      status,
    } as RejectReviewResult;
  }

  return {
    loadingStates,
    messages,
    payloads,
    refreshCount: () => refreshCount,
    options: {
      apiBaseUrl: "https://api.example.test",
      formData: buildRejectionFormData(),
      refreshDocumentView: () => {
        refreshCount += 1;
      },
      rejectReview: runRejectReview,
      setIsRejecting: (isRejecting: boolean) => {
        loadingStates.push(isRejecting);
      },
      setMessage: (message: string | null) => {
        messages.push(message);
      },
      sourceDocumentId: SOURCE_DOCUMENT_ID,
    },
  };
}

test("renders rejection dialog with required reason and optional note", () => {
  const html = renderToStaticMarkup(
    <ReviewRejectionButtonView isRejecting={false} message={null} onRejectReview={() => {}} />,
  );

  assert.match(html, /Reject document/);
  assert.match(html, /Rejection reason/);
  assert.match(html, /required/);
  assert.match(html, /Rejection note/);
  assert.match(html, /Unsupported document/);
  assert.match(html, /Duplicate document/);
  assert.match(html, /remain traceable to evidence/);
  assert.doesNotMatch(html, /Approve|Restore|Reopen|Financial movement UI|Dashboard/);
});

test("renders disabled loading state", () => {
  const html = renderToStaticMarkup(
    <ReviewRejectionButtonView isRejecting={true} message={null} onRejectReview={() => {}} />,
  );

  assert.match(html, /disabled/);
  assert.match(html, /Rejecting document/);
});

test("missing rejection reason does not call API or refresh", async () => {
  const recorder = buildActionRecorder("rejected");

  await runReviewRejectionAction({
    ...recorder.options,
    formData: buildRejectionFormData({ reason: "" }),
  });

  assert.deepEqual(recorder.loadingStates, []);
  assert.equal(recorder.refreshCount(), 0);
  assert.deepEqual(recorder.payloads, []);
  assert.deepEqual(recorder.messages, [
    "Select a rejection reason before rejecting the document.",
  ]);
});

test("successful review rejection refreshes detail and shows success message", async () => {
  const recorder = buildActionRecorder("rejected");

  await runReviewRejectionAction(recorder.options);

  assert.deepEqual(recorder.loadingStates, [true, false]);
  assert.equal(recorder.refreshCount(), 1);
  assert.deepEqual(recorder.payloads, [
    {
      rejectionReason: "unsupported_document",
      rejectionNote: "Unsupported document.",
    },
  ]);
  assert.deepEqual(recorder.messages, [
    null,
    "Document rejected. It will not create financial movements.",
  ]);
});

test("failed review rejection shows error and does not refresh detail", async () => {
  const recorder = buildActionRecorder("already_confirmed");

  await runReviewRejectionAction(recorder.options);

  assert.deepEqual(recorder.loadingStates, [true, false]);
  assert.equal(recorder.refreshCount(), 0);
  assert.deepEqual(recorder.messages, [
    null,
    "This document was already confirmed and cannot be rejected.",
  ]);
});
