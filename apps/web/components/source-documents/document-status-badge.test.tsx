import assert from "node:assert/strict";
import test from "node:test";

import {
  documentProcessingStatusLabels,
  documentProcessingStatuses,
  documentStorageStatusLabels,
  documentStorageStatuses,
} from "@controlpyme/shared";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  DocumentProcessingStatusBadge,
  DocumentStorageStatusBadge,
} from "./document-status-badge";

test("renders every processing status as a visible non-interactive badge", () => {
  for (const status of documentProcessingStatuses) {
    const html = renderToStaticMarkup(<DocumentProcessingStatusBadge status={status} />);
    const label = documentProcessingStatusLabels[status];

    assert.match(html, new RegExp(`>${label}</span>`));
    assert.match(html, new RegExp(`aria-label="Processing status: ${label}"`));
    assert.match(html, new RegExp(`data-status-badge-value="${status}"`));
    assert.doesNotMatch(html, /<a\b|<button\b/);
  }
});

test("renders every storage status as a visible non-interactive badge", () => {
  for (const status of documentStorageStatuses) {
    const html = renderToStaticMarkup(<DocumentStorageStatusBadge status={status} />);
    const label = documentStorageStatusLabels[status];

    assert.match(html, new RegExp(`>${label}</span>`));
    assert.match(html, new RegExp(`aria-label="Storage status: ${label}"`));
    assert.match(html, new RegExp(`data-status-badge-value="${status}"`));
    assert.doesNotMatch(html, /<a\b|<button\b/);
  }
});

test("does not introduce non-domain status labels", () => {
  const html = renderToStaticMarkup(
    <>
      {documentProcessingStatuses.map((status) => (
        <DocumentProcessingStatusBadge key={status} status={status} />
      ))}
      {documentStorageStatuses.map((status) => (
        <DocumentStorageStatusBadge key={status} status={status} />
      ))}
    </>,
  );

  assert.doesNotMatch(html, /Corrected|Approved|Reopened|Restored/i);
});
