import assert from "node:assert/strict";
import test from "node:test";

import {
  buildReviewQueueEndpoint,
  getReviewQueue,
  normalizeApiBaseUrl,
} from "./source-documents";

const originalApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

test.afterEach(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = originalApiBaseUrl;
});

test("builds review queue endpoint without filters", () => {
  assert.equal(
    buildReviewQueueEndpoint({ apiBaseUrl: "https://api.example.test/" }),
    "https://api.example.test/source-documents/review-queue",
  );
});

test("builds review queue endpoint with status and limit filters", () => {
  assert.equal(
    buildReviewQueueEndpoint({
      apiBaseUrl: "https://api.example.test/",
      limit: 10,
      status: "review_required",
    }),
    "https://api.example.test/source-documents/review-queue?status=review_required&limit=10",
  );
});

test("normalizes optional API base URL", () => {
  assert.equal(normalizeApiBaseUrl("https://api.example.test/"), "https://api.example.test");
  assert.equal(normalizeApiBaseUrl(null), null);
  assert.equal(normalizeApiBaseUrl(undefined), null);
});

test("fetches review queue with no-store cache", async () => {
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test/";
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];

  const result = await getReviewQueue({
    fetchQueue: async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ input, init });
      return {
        json: async () => ({
          items: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              source_channel: "manual_upload",
              original_filename: "factura-a.pdf",
              content_type: "application/pdf",
              file_size_bytes: 12345,
              evidence_type_hint: "invoice",
              processing_status: "review_required",
              storage_status: "stored",
              received_at: "2026-06-23T06:10:00Z",
            },
          ],
        }),
        ok: true,
      } as Response;
    },
    status: "review_required",
  });

  assert.equal(result.status, "loaded");
  assert.equal(result.items[0]?.original_filename, "factura-a.pdf");
  assert.equal(
    calls[0]?.input,
    "https://api.example.test/source-documents/review-queue?status=review_required",
  );
  assert.deepEqual(calls[0]?.init, { cache: "no-store" });
});

test("returns not_configured without calling fetch", async () => {
  delete process.env.NEXT_PUBLIC_API_BASE_URL;
  let called = false;

  const result = await getReviewQueue({
    fetchQueue: async () => {
      called = true;
      return { ok: true } as Response;
    },
  });

  assert.deepEqual(result, { items: [], status: "not_configured" });
  assert.equal(called, false);
});

test("returns unavailable when response is not ok", async () => {
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";

  const result = await getReviewQueue({
    fetchQueue: async () => ({ ok: false, status: 500 }) as Response,
  });

  assert.deepEqual(result, { items: [], status: "unavailable" });
});

test("returns unavailable when fetch throws", async () => {
  process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";

  const result = await getReviewQueue({
    fetchQueue: async () => {
      throw new Error("network failure");
    },
  });

  assert.deepEqual(result, { items: [], status: "unavailable" });
});
