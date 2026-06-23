import assert from "node:assert/strict";
import test from "node:test";

import {
  buildEvidenceAccessEndpoint,
  canRequestEvidenceAccess,
  normalizeApiBaseUrl,
} from "./evidence-access";

test("builds the explicit secure evidence access endpoint", () => {
  assert.equal(
    buildEvidenceAccessEndpoint(
      "https://api.example.test/",
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ),
    "https://api.example.test/source-documents/11111111-1111-4111-8111-111111111111/evidence/22222222-2222-4222-8222-222222222222/access",
  );
});

test("normalizes optional API base URL", () => {
  assert.equal(normalizeApiBaseUrl("https://api.example.test/"), "https://api.example.test");
  assert.equal(normalizeApiBaseUrl(undefined), null);
});

test("allows evidence access requests only for stored evidence", () => {
  assert.equal(canRequestEvidenceAccess("stored"), true);
  assert.equal(canRequestEvidenceAccess("pending"), false);
  assert.equal(canRequestEvidenceAccess("failed"), false);
  assert.equal(canRequestEvidenceAccess("not_stored"), false);
});
