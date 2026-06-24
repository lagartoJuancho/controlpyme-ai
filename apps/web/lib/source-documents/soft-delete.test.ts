import assert from "node:assert/strict";
import test from "node:test";

import { buildSourceDocumentSoftDeleteEndpoint } from "./soft-delete";

test("builds source document soft delete endpoint", () => {
  assert.equal(
    buildSourceDocumentSoftDeleteEndpoint(
      "https://api.example.test/",
      "11111111-1111-4111-8111-111111111111",
    ),
    "https://api.example.test/source-documents/11111111-1111-4111-8111-111111111111",
  );
});
