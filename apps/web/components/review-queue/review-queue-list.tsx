import {
  evidenceTypeHintLabels,
} from "@controlpyme/shared";
import Link from "next/link";
import React from "react";

import {
  DocumentProcessingStatusBadge,
  DocumentStorageStatusBadge,
} from "../source-documents/document-status-badge";
import type {
  ReviewQueueResult,
  ReviewQueueStatusFilter,
} from "../../lib/review-queue/source-documents";
import { formatFileSize, formatMetadataTimestamp, sourceChannelLabel } from "../../lib/upload/formatters";

function reviewQueueStatusMessage(status: ReviewQueueResult["status"]): string | null {
  if (status === "not_configured") {
    return "Review queue API is not configured yet. Set NEXT_PUBLIC_API_BASE_URL to load documents.";
  }

  if (status === "unavailable") {
    return "Review queue is temporarily unavailable.";
  }

  return null;
}

function filterHref(status?: ReviewQueueStatusFilter): string {
  return status ? `/workspace/review?status=${status}` : "/workspace/review";
}

export function ReviewQueueList({
  activeStatus,
  queue,
}: {
  activeStatus?: ReviewQueueStatusFilter;
  queue: ReviewQueueResult;
}) {
  const statusMessage = reviewQueueStatusMessage(queue.status);

  return (
    <section
      aria-labelledby="review-queue-title"
      style={{
        display: "grid",
        gap: "16px",
        maxWidth: "1080px",
      }}
    >
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Human review workflow</p>
        <h1 id="review-queue-title" style={{ fontSize: "2rem", margin: "8px 0" }}>
          Review queue
        </h1>
        <p style={{ color: "#64748b", margin: 0 }}>
          Documents listed here are marked as review required or review recommended. Review actions
          are intentionally out of scope for this list.
        </p>
      </div>

      <nav aria-label="Review queue filters" style={{ display: "flex", gap: "12px" }}>
        <Link aria-current={activeStatus === undefined ? "page" : undefined} href={filterHref()}>
          All
        </Link>
        <Link
          aria-current={activeStatus === "review_required" ? "page" : undefined}
          href={filterHref("review_required")}
        >
          Review required
        </Link>
        <Link
          aria-current={activeStatus === "review_recommended" ? "page" : undefined}
          href={filterHref("review_recommended")}
        >
          Review recommended
        </Link>
      </nav>

      {statusMessage ? (
        <p
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: "12px",
            color: "#92400e",
            margin: 0,
            padding: "16px",
          }}
        >
          {statusMessage}
        </p>
      ) : null}

      {queue.items.length === 0 ? (
        <p
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            color: "#64748b",
            margin: 0,
            padding: "16px",
          }}
        >
          No documents require review yet.
        </p>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {queue.items.map((item) => (
            <article
              key={item.id}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                display: "grid",
                gap: "12px",
                padding: "16px",
              }}
            >
              <div>
                <h2 style={{ fontSize: "1.25rem", margin: 0 }}>{item.original_filename}</h2>
                <p style={{ color: "#64748b", margin: "4px 0 0" }}>
                  {formatMetadataTimestamp(item.received_at)}
                </p>
              </div>

              <dl
                style={{
                  display: "grid",
                  gap: "8px",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  margin: 0,
                }}
              >
                <div>
                  <dt style={{ color: "#64748b" }}>Source channel</dt>
                  <dd style={{ margin: 0 }}>{sourceChannelLabel(item.source_channel)}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Evidence hint</dt>
                  <dd style={{ margin: 0 }}>{evidenceTypeHintLabels[item.evidence_type_hint]}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Review status</dt>
                  <dd style={{ margin: 0 }}>
                    <DocumentProcessingStatusBadge status={item.processing_status} />
                  </dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Storage status</dt>
                  <dd style={{ margin: 0 }}>
                    <DocumentStorageStatusBadge status={item.storage_status} />
                  </dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Content type</dt>
                  <dd style={{ margin: 0 }}>{item.content_type}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>File size</dt>
                  <dd style={{ margin: 0 }}>{formatFileSize(item.file_size_bytes)}</dd>
                </div>
              </dl>

              <Link href={`/workspace/documents/${item.id}`}>Open document detail</Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
