import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { ManualUploadHistoryResult } from "../../lib/upload/history";
import { ManualUploadHistory } from "./manual-upload-history";

function buildHistory(overrides: Partial<ManualUploadHistoryResult> = {}): ManualUploadHistoryResult {
  return {
    items: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        source_channel: "manual_upload",
        original_filename: "factura-a.pdf",
        content_type: "application/pdf",
        file_size_bytes: 123456,
        evidence_type_hint: "invoice",
        processing_status: "processed",
        storage_status: "stored",
        received_at: "2026-06-23T06:10:00Z",
        uploaded_by_user_id: "22222222-2222-4222-8222-222222222222",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        source_channel: "manual_upload",
        original_filename: "rejected-ticket.png",
        content_type: "image/png",
        file_size_bytes: 2048,
        evidence_type_hint: "ticket",
        processing_status: "rejected",
        storage_status: "stored",
        received_at: "2026-06-23T06:12:00Z",
        uploaded_by_user_id: "22222222-2222-4222-8222-222222222222",
      },
    ],
    status: "loaded",
    ...overrides,
  };
}

test("renders upload history rows with status badges", () => {
  const html = renderToStaticMarkup(<ManualUploadHistory history={buildHistory()} />);

  assert.match(html, /factura-a\.pdf/);
  assert.match(html, /rejected-ticket\.png/);
  assert.match(html, /data-status-badge-kind="processing"/);
  assert.match(html, /data-status-badge-kind="storage"/);
  assert.match(html, /aria-label="Processing status: Processed"/);
  assert.match(html, /aria-label="Processing status: Rejected"/);
  assert.match(html, /aria-label="Storage status: Stored"/);
  assert.match(html, /href="\/workspace\/documents\/11111111-1111-4111-8111-111111111111"/);
  assert.doesNotMatch(html, /<button\b/);
  assert.doesNotMatch(html, /Corrected|Approve|Restore|Reopen|Financial movement|Dashboard/i);
});

test("renders upload history empty and unavailable states", () => {
  assert.match(
    renderToStaticMarkup(<ManualUploadHistory history={{ items: [], status: "loaded" }} />),
    /No manual upload metadata has been registered yet/,
  );
  assert.match(
    renderToStaticMarkup(<ManualUploadHistory history={{ items: [], status: "unavailable" }} />),
    /Upload history is temporarily unavailable/,
  );
});
