import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ReviewConfirmationButtonView,
  runReviewConfirmationAction,
} from "./review-confirmation-button";
import type { ConfirmReviewResult } from "../../lib/source-documents/review-confirmation";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";

type ButtonElement = React.ReactElement<{
  children?: React.ReactNode;
  onClick?: () => void;
}>;

function findButton(node: React.ReactNode): ButtonElement {
  if (!React.isValidElement(node)) {
    throw new Error("button_not_found");
  }

  if (node.type === "button") {
    return node as ButtonElement;
  }

  const children = (node.props as { children?: React.ReactNode }).children;
  const childNodes = React.Children.toArray(children);

  for (const childNode of childNodes) {
    if (!React.isValidElement(childNode)) {
      continue;
    }

    try {
      return findButton(childNode);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "button_not_found") {
        throw error;
      }
    }
  }

  throw new Error("button_not_found");
}

function buildActionRecorder(status: ConfirmReviewResult["status"]) {
  const loadingStates: boolean[] = [];
  const messages: Array<string | null> = [];
  let refreshCount = 0;

  async function runConfirmReview(): Promise<ConfirmReviewResult> {
    return {
      decision: status === "confirmed" ? {
        id: "22222222-2222-4222-8222-222222222222",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
        decisionType: "confirm" as const,
        previousProcessingStatus: "review_required" as const,
        newProcessingStatus: "processed" as const,
        decidedByUserId: "33333333-3333-4333-8333-333333333333",
        decidedAt: "2026-06-23T06:20:00Z",
        confirmationNote: null,
        auditEventName: "review_decision_confirmed" as const,
      } : null,
      status,
    } as ConfirmReviewResult;
  }

  return {
    loadingStates,
    messages,
    refreshCount: () => refreshCount,
    options: {
      apiBaseUrl: "https://api.example.test",
      confirmReview: runConfirmReview,
      refreshDocumentView: () => {
        refreshCount += 1;
      },
      setIsConfirming: (isConfirming: boolean) => {
        loadingStates.push(isConfirming);
      },
      setMessage: (message: string | null) => {
        messages.push(message);
      },
      sourceDocumentId: SOURCE_DOCUMENT_ID,
    },
  };
}

test("renders confirm review action and explanatory copy", () => {
  const html = renderToStaticMarkup(
    <ReviewConfirmationButtonView
      isConfirming={false}
      message={null}
      onConfirmReview={() => {}}
    />,
  );

  assert.match(html, /Confirm review/);
  assert.match(html, /marks the document as processed/);
  assert.match(html, /does not create a financial movement/);
  assert.doesNotMatch(html, /Correct|Reject|Approve/);
});

test("clicking the confirm review button invokes the action handler", () => {
  let clicked = false;
  const element = ReviewConfirmationButtonView({
    isConfirming: false,
    message: null,
    onConfirmReview: () => {
      clicked = true;
    },
  });

  const button = findButton(element);
  button.props.onClick?.();

  assert.equal(clicked, true);
});

test("renders disabled loading state", () => {
  const html = renderToStaticMarkup(
    <ReviewConfirmationButtonView
      isConfirming={true}
      message={null}
      onConfirmReview={() => {}}
    />,
  );

  assert.match(html, /disabled/);
  assert.match(html, /Confirming review/);
});

test("confirmed review action refreshes detail and shows success message", async () => {
  const recorder = buildActionRecorder("confirmed");

  await runReviewConfirmationAction(recorder.options);

  assert.deepEqual(recorder.loadingStates, [true, false]);
  assert.equal(recorder.refreshCount(), 1);
  assert.deepEqual(recorder.messages, [
    null,
    "Review confirmed. The document is now processed for future movement creation; no financial movement was created.",
  ]);
});

test("failed review action shows error and does not refresh detail", async () => {
  const recorder = buildActionRecorder("request_failed");

  await runReviewConfirmationAction(recorder.options);

  assert.deepEqual(recorder.loadingStates, [true, false]);
  assert.equal(recorder.refreshCount(), 0);
  assert.deepEqual(recorder.messages, [
    null,
    "Review confirmation is temporarily unavailable.",
  ]);
});
