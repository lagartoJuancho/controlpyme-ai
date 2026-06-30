import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ReviewQueueList } from "./review-queue-list";
import type { ReviewQueueResult } from "../../lib/review-queue/source-documents";

function buildQueue(overrides: Partial<ReviewQueueResult> = {}): ReviewQueueResult {
  return {
    items: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        source_channel: "manual_upload",
        original_filename: "factura-a.pdf",
        content_type: "application/pdf",
        file_size_bytes: 123456,
        evidence_type_hint: "invoice",
        processing_status: "review_required",
        storage_status: "stored",
        received_at: "2026-06-23T06:10:00Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        source_channel: "whatsapp",
        original_filename: "ticket.png",
        content_type: "image/png",
        file_size_bytes: 2048,
        evidence_type_hint: "ticket",
        processing_status: "review_recommended",
        storage_status: "stored",
        received_at: "2026-06-23T06:12:00Z",
      },
    ],
    status: "loaded",
    ...overrides,
  };
}

test("renders empty state", () => {
  const html = renderToStaticMarkup(<ReviewQueueList queue={{ items: [], status: "loaded" }} />);

  assert.match(html, /Review queue/);
  assert.match(html, /No documents require review yet/);
});

test("renders review queue rows with labels", () => {
  const html = renderToStaticMarkup(<ReviewQueueList queue={buildQueue()} />);

  assert.match(html, /factura-a\.pdf/);
  assert.match(html, /ticket\.png/);
  assert.match(html, /Manual upload/);
  assert.match(html, /WhatsApp/);
  assert.match(html, /Invoice/);
  assert.match(html, /Ticket/);
  assert.match(html, /Review required/);
  assert.match(html, /Review recommended/);
  assert.match(html, /Stored/);
  assert.match(html, /data-status-badge-kind="processing"/);
  assert.match(html, /data-status-badge-kind="storage"/);
  assert.match(html, /aria-label="Processing status: Review required"/);
  assert.match(html, /aria-label="Processing status: Review recommended"/);
  assert.match(html, /aria-label="Storage status: Stored"/);
  assert.match(html, /120\.6 KB/);
  assert.match(html, /2\.0 KB/);
  assert.doesNotMatch(html, /<button\b/);
  assert.doesNotMatch(html, /Corrected|Approve|Restore|Reopen|Financial movement|Dashboard/i);
});

test("renders filter links and active filter", () => {
  const html = renderToStaticMarkup(
    <ReviewQueueList activeStatus="review_required" queue={buildQueue()} />,
  );

  assert.match(html, /href="\/workspace\/review"/);
  assert.match(html, /href="\/workspace\/review\?status=review_required"/);
  assert.match(html, /href="\/workspace\/review\?status=review_recommended"/);
  assert.match(html, /aria-current="page" href="\/workspace\/review\?status=review_required"/);
});

test("renders detail navigation links", () => {
  const html = renderToStaticMarkup(<ReviewQueueList queue={buildQueue()} />);

  assert.match(
    html,
    /href="\/workspace\/documents\/11111111-1111-4111-8111-111111111111"/,
  );
  assert.match(
    html,
    /href="\/workspace\/documents\/22222222-2222-4222-8222-222222222222"/,
  );
  assert.match(html, /Open document detail/);
});

test("renders API unavailable state", () => {
  const html = renderToStaticMarkup(<ReviewQueueList queue={{ items: [], status: "unavailable" }} />);

  assert.match(html, /Review queue is temporarily unavailable/);
});
