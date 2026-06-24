import assert from "node:assert/strict";
import test from "node:test";

import {
  buildManualUploadEvidenceEndpoint,
  buildManualUploadEvidenceFormData,
  normalizeApiBaseUrl,
  uploadManualEvidence,
} from "./evidence-upload";

const file = new File(["pdf bytes"], "factura-a.pdf", { type: "application/pdf" });

test("builds manual upload evidence endpoint", () => {
  assert.equal(
    buildManualUploadEvidenceEndpoint("https://api.example.test/"),
    "https://api.example.test/source-documents/manual-upload/evidence",
  );
});

test("normalizes optional API base URL", () => {
  assert.equal(normalizeApiBaseUrl("https://api.example.test/"), "https://api.example.test");
  assert.equal(normalizeApiBaseUrl(null), null);
  assert.equal(normalizeApiBaseUrl(undefined), null);
});

test("builds manual upload evidence form data", () => {
  const formData = buildManualUploadEvidenceFormData(file, "invoice");

  assert.equal(formData.get("file"), file);
  assert.equal(formData.get("original_filename"), "factura-a.pdf");
  assert.equal(formData.get("content_type"), "application/pdf");
  assert.equal(formData.get("file_size_bytes"), String(file.size));
  assert.equal(formData.get("evidence_type_hint"), "invoice");
});

test("uploads evidence with POST multipart form data and no manual content type", async () => {
  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];

  const result = await uploadManualEvidence({
    apiBaseUrl: "https://api.example.test/",
    evidenceTypeHint: "invoice",
    fetchUpload: async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ input, init });
      return {
        json: async () => ({
          id: "11111111-1111-4111-8111-111111111111",
          original_filename: "factura-a.pdf",
        }),
        ok: true,
      } as Response;
    },
    file,
  });

  assert.equal(result.status, "success");
  assert.equal(calls[0]?.input, "https://api.example.test/source-documents/manual-upload/evidence");
  assert.equal(calls[0]?.init?.method, "POST");
  assert.ok(calls[0]?.init?.body instanceof FormData);
  assert.equal(calls[0]?.init?.headers, undefined);
});

test("returns request_failed when upload response is not ok", async () => {
  const result = await uploadManualEvidence({
    apiBaseUrl: "https://api.example.test/",
    evidenceTypeHint: "invoice",
    fetchUpload: async () =>
      ({
        ok: false,
        status: 422,
      }) as Response,
    file,
  });

  assert.deepEqual(result, { responseStatus: 422, status: "request_failed" });
});

test("returns network_error when upload request throws", async () => {
  const result = await uploadManualEvidence({
    apiBaseUrl: "https://api.example.test/",
    evidenceTypeHint: "invoice",
    fetchUpload: async () => {
      throw new Error("network failure");
    },
    file,
  });

  assert.deepEqual(result, { status: "network_error" });
});

test("returns not_configured without calling fetch", async () => {
  let called = false;

  const result = await uploadManualEvidence({
    apiBaseUrl: null,
    evidenceTypeHint: "invoice",
    fetchUpload: async () => {
      called = true;
      return { ok: true } as Response;
    },
    file,
  });

  assert.deepEqual(result, { status: "not_configured" });
  assert.equal(called, false);
});
