import {
  documentProcessingStatusLabels,
  documentStorageStatusLabels,
  evidenceTypeHintLabels,
} from "@controlpyme/shared";
import React from "react";

import { getApiBaseUrl } from "../../lib/source-documents/detail";
import type { SourceDocumentDetail } from "../../lib/source-documents/detail";
import { formatFileSize, formatMetadataTimestamp, sourceChannelLabel } from "../../lib/upload/formatters";
import { EvidenceAccessButton } from "./evidence-access-button";

function objectRoleLabel(objectRole: string): string {
  if (objectRole === "original") {
    return "Original evidence";
  }

  return objectRole.replaceAll("_", " ");
}

type EvidenceMetadataSectionProps = {
  detail: SourceDocumentDetail;
  apiBaseUrl?: string | null;
};

export function EvidenceMetadataSection({
  apiBaseUrl = getApiBaseUrl(),
  detail,
}: EvidenceMetadataSectionProps) {
  return (
    <section
      aria-labelledby="evidence-metadata-title"
      style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "16px",
        display: "grid",
        gap: "20px",
        maxWidth: "920px",
        padding: "24px",
      }}
    >
      <div>
        <p style={{ color: "#475569", margin: 0 }}>Evidence / Evidencia</p>
        <h2 id="evidence-metadata-title" style={{ fontSize: "1.25rem", margin: "8px 0" }}>
          Safe evidence metadata
        </h2>
        <p style={{ color: "#64748b", margin: 0 }}>
          This section shows review metadata already exposed by the document detail read model. It
          does not load previews or generate access references automatically.
        </p>
      </div>

      <dl
        style={{
          display: "grid",
          gap: "12px",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          margin: 0,
        }}
      >
        <div>
          <dt style={{ color: "#64748b" }}>Original filename</dt>
          <dd style={{ margin: 0 }}>{detail.originalFilename}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Source channel</dt>
          <dd style={{ margin: 0 }}>{sourceChannelLabel(detail.sourceChannel)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Upload date</dt>
          <dd style={{ margin: 0 }}>{formatMetadataTimestamp(detail.receivedAt)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Content type</dt>
          <dd style={{ margin: 0 }}>{detail.contentType}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>File size</dt>
          <dd style={{ margin: 0 }}>{formatFileSize(detail.fileSizeBytes)}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Evidence hint</dt>
          <dd style={{ margin: 0 }}>{evidenceTypeHintLabels[detail.evidenceTypeHint]}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Processing status</dt>
          <dd style={{ margin: 0 }}>
            {documentProcessingStatusLabels[detail.processingStatus]}
          </dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Storage status</dt>
          <dd style={{ margin: 0 }}>{documentStorageStatusLabels[detail.storageStatus]}</dd>
        </div>
      </dl>

      {detail.evidence.objects.length === 0 ? (
        <p
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            color: "#64748b",
            margin: 0,
            padding: "16px",
          }}
        >
          No stored evidence object is associated with this document yet.
        </p>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {detail.evidence.objects.map((evidenceObject) => (
            <article
              key={evidenceObject.id}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                display: "grid",
                gap: "12px",
                padding: "16px",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>{objectRoleLabel(evidenceObject.objectRole)}</h3>
                <p style={{ color: "#64748b", margin: "4px 0 0" }}>
                  Stored {formatMetadataTimestamp(evidenceObject.storedAt)}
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
                  <dt style={{ color: "#64748b" }}>Object role</dt>
                  <dd style={{ margin: 0 }}>{objectRoleLabel(evidenceObject.objectRole)}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Content type</dt>
                  <dd style={{ margin: 0 }}>{evidenceObject.contentType}</dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Object size</dt>
                  <dd style={{ margin: 0 }}>
                    {formatFileSize(evidenceObject.contentLengthBytes)}
                  </dd>
                </div>
                <div>
                  <dt style={{ color: "#64748b" }}>Checksum</dt>
                  <dd style={{ margin: 0 }}>{evidenceObject.checksum}</dd>
                </div>
              </dl>

              <EvidenceAccessButton
                apiBaseUrl={apiBaseUrl}
                evidenceObject={evidenceObject}
                sourceDocumentId={detail.id}
                storageStatus={detail.storageStatus}
              />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
