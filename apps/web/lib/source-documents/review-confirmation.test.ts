import assert from "node:assert/strict";
import test from "node:test";

import {
  buildConfirmReviewEndpoint,
  canConfirmReview,
  confirmSourceDocumentReview,
} from "./review-confirmation";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";

test("builds the explicit review confirmation endpoint", () => {
  assert.equal(
    buildConfirmReviewEndpoint("https://api.example.test/", SOURCE_DOCUMENT_ID),
    `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}/review/confirm`,
  );
});

test("allows review confirmation only for review statuses", () => {
  assert.equal(canConfirmReview("review_required"), true);
  assert.equal(canConfirmReview("review_recommended"), true);
  assert.equal(canConfirmReview("processed"), false);
  assert.equal(canConfirmReview("stored"), false);
  assert.equal(canConfirmReview("failed"), false);
  assert.equal(canConfirmReview("rejected"), false);
  assert.equal(canConfirmReview("uploaded"), false);
  assert.equal(canConfirmReview("processing"), false);
});

test("posts confirmation payload with null note", async () => {
  const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const result = await confirmSourceDocumentReview({
    apiBaseUrl: "https://api.example.test/",
    fetchDocument: async (input, init) => {
      fetchCalls.push({ input, init });
      return Response.json({
        id: "22222222-2222-4222-8222-222222222222",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
        decisionType: "confirm",
        previousProcessingStatus: "review_required",
        newProcessingStatus: "processed",
        decidedByUserId: "33333333-3333-4333-8333-333333333333",
        decidedAt: "2026-06-23T06:20:00Z",
        confirmationNote: null,
        auditEventName: "review_decision_confirmed",
      });
    },
    sourceDocumentId: SOURCE_DOCUMENT_ID,
  });

  assert.equal(result.status, "confirmed");
  assert.equal(result.decision?.newProcessingStatus, "processed");
  assert.equal(fetchCalls[0]?.input, `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}/review/confirm`);
  assert.deepEqual(fetchCalls[0]?.init, {
    body: JSON.stringify({ confirmationNote: null }),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });
});

test("maps confirmation response failures", async () => {
  assert.equal(
    (
      await confirmSourceDocumentReview({
        apiBaseUrl: null,
        fetchDocument: async () => Response.json({}),
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "not_configured",
  );
  assert.equal(
    (
      await confirmSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => new Response(null, { status: 404 }),
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "not_found",
  );
  assert.equal(
    (
      await confirmSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => new Response(null, { status: 409 }),
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "invalid_status",
  );
  assert.equal(
    (
      await confirmSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => new Response(null, { status: 500 }),
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "request_failed",
  );
  assert.equal(
    (
      await confirmSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => {
          throw new Error("network_failure");
        },
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "network_error",
  );
});
