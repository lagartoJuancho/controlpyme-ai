import {
  evidenceTypeHintLabels,
} from "@controlpyme/shared";
import Link from "next/link";
import React from "react";

import {
  DocumentProcessingStatusBadge,
  DocumentStorageStatusBadge,
} from "../source-documents/document-status-badge";
import type { ManualUploadHistoryItem, ManualUploadHistoryResult } from "../../lib/upload/history";
import { formatFileSize, formatMetadataTimestamp, sourceChannelLabel } from "../../lib/upload/formatters";

function historyStatusMessage(status: ManualUploadHistoryResult["status"]): string | null {
  if (status === "not_configured") {
    return "Upload history API is not configured yet. Set NEXT_PUBLIC_API_BASE_URL to load metadata from the API.";
  }

  if (status === "unavailable") {
    return "Upload history is temporarily unavailable.";
  }

  return null;
}

export function ManualUploadHistory({ history }: { history: ManualUploadHistoryResult }) {
  const statusMessage = historyStatusMessage(history.status);

  return (
    <section
      aria-labelledby="manual-upload-history-title"
      style={{
        display: "grid",
        gap: "16px",
        marginTop: "32px",
        maxWidth: "920px",
      }}
    >
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Metadata-only history</p>
        <h2 id="manual-upload-history-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Recent uploads
        </h2>
        <p style={{ color: "#64748b", margin: 0 }}>
          These rows show registered SourceDocument metadata. Open document detail to review stored
          evidence metadata and request controlled access when available.
        </p>
      </div>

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

      {history.items.length === 0 ? (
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
          No manual upload metadata has been registered yet.
        </p>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {history.items.map((item) => (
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
                <h3 style={{ margin: 0 }}>{item.original_filename}</h3>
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
                  <dt style={{ color: "#64748b" }}>Evidence hint</dt>
                  <dd style={{ margin: 0 }}>{evidenceTypeHintLabels[item.evidence_type_hint]}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Source channel</dt>
                  <dd style={{ margin: 0 }}>{sourceChannelLabel(item.source_channel)}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Processing status</dt>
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

              <Link href={`/workspace/documents/${item.id}`}>View document detail</Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
