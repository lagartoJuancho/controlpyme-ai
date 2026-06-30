import assert from "node:assert/strict";
import test from "node:test";

import {
  buildRejectReviewEndpoint,
  canRejectReview,
  rejectSourceDocumentReview,
} from "./review-rejection";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";

test("builds the explicit review rejection endpoint", () => {
  assert.equal(
    buildRejectReviewEndpoint("https://api.example.test/", SOURCE_DOCUMENT_ID),
    `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}/review/reject`,
  );
});

test("allows review rejection only for review statuses", () => {
  assert.equal(canRejectReview("review_required"), true);
  assert.equal(canRejectReview("review_recommended"), true);
  assert.equal(canRejectReview("processed"), false);
  assert.equal(canRejectReview("stored"), false);
  assert.equal(canRejectReview("failed"), false);
  assert.equal(canRejectReview("rejected"), false);
  assert.equal(canRejectReview("uploaded"), false);
  assert.equal(canRejectReview("processing"), false);
});

test("posts rejection payload with reason and optional note", async () => {
  const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const result = await rejectSourceDocumentReview({
    apiBaseUrl: "https://api.example.test/",
    fetchDocument: async (input, init) => {
      fetchCalls.push({ input, init });
      return Response.json({
        rejectionId: "22222222-2222-4222-8222-222222222222",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
        previousProcessingStatus: "review_required",
        newProcessingStatus: "rejected",
        rejectedByUserId: "33333333-3333-4333-8333-333333333333",
        rejectedAt: "2026-06-23T06:25:00Z",
        rejectionReason: "unsupported_document",
        rejectionNote: "Unsupported document.",
        auditEventName: "review_decision_rejected",
      });
    },
    rejectionNote: "Unsupported document.",
    rejectionReason: "unsupported_document",
    sourceDocumentId: SOURCE_DOCUMENT_ID,
  });

  assert.equal(result.status, "rejected");
  assert.equal(result.rejection?.newProcessingStatus, "rejected");
  assert.equal(fetchCalls[0]?.input, `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}/review/reject`);
  assert.deepEqual(fetchCalls[0]?.init, {
    body: JSON.stringify({
      rejectionReason: "unsupported_document",
      rejectionNote: "Unsupported document.",
    }),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });
});

test("maps rejection response failures", async () => {
  assert.equal(
    (
      await rejectSourceDocumentReview({
        apiBaseUrl: null,
        fetchDocument: async () => Response.json({}),
        rejectionReason: "other",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "not_configured",
  );
  assert.equal(
    (
      await rejectSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => new Response(null, { status: 404 }),
        rejectionReason: "other",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "not_found",
  );
  assert.equal(
    (
      await rejectSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () =>
          Response.json({ detail: { code: "document_already_confirmed" } }, { status: 409 }),
        rejectionReason: "other",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "already_confirmed",
  );
  assert.equal(
    (
      await rejectSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () =>
          Response.json({ detail: { code: "invalid_review_rejection_status" } }, { status: 409 }),
        rejectionReason: "other",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "invalid_status",
  );
  assert.equal(
    (
      await rejectSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => new Response(null, { status: 500 }),
        rejectionReason: "other",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "request_failed",
  );
  assert.equal(
    (
      await rejectSourceDocumentReview({
        apiBaseUrl: "https://api.example.test",
        fetchDocument: async () => {
          throw new Error("network_failure");
        },
        rejectionReason: "other",
        sourceDocumentId: SOURCE_DOCUMENT_ID,
      })
    ).status,
    "network_error",
  );
});
