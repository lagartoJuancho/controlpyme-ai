import {
  documentProcessingStatusLabels,
  documentStorageStatusLabels,
  type DocumentProcessingStatus,
  type DocumentStorageStatus,
} from "@controlpyme/shared";
import React from "react";

type BadgeStyle = {
  background: string;
  border: string;
  color: string;
};

const processingStatusStyles = {
  uploaded: {
    background: "#eff6ff",
    border: "#bfdbfe",
    color: "#1d4ed8",
  },
  stored: {
    background: "#ecfeff",
    border: "#a5f3fc",
    color: "#0e7490",
  },
  processing: {
    background: "#eef2ff",
    border: "#c7d2fe",
    color: "#4338ca",
  },
  processed: {
    background: "#ecfdf5",
    border: "#bbf7d0",
    color: "#15803d",
  },
  review_recommended: {
    background: "#fffbeb",
    border: "#fde68a",
    color: "#b45309",
  },
  review_required: {
    background: "#fff7ed",
    border: "#fed7aa",
    color: "#c2410c",
  },
  failed: {
    background: "#fef2f2",
    border: "#fecaca",
    color: "#b91c1c",
  },
  rejected: {
    background: "#fff1f2",
    border: "#fecdd3",
    color: "#be123c",
  },
} satisfies Record<DocumentProcessingStatus, BadgeStyle>;

const storageStatusStyles = {
  not_stored: {
    background: "#f8fafc",
    border: "#cbd5e1",
    color: "#475569",
  },
  pending: {
    background: "#fffbeb",
    border: "#fde68a",
    color: "#b45309",
  },
  stored: {
    background: "#ecfdf5",
    border: "#bbf7d0",
    color: "#15803d",
  },
  failed: {
    background: "#fef2f2",
    border: "#fecaca",
    color: "#b91c1c",
  },
} satisfies Record<DocumentStorageStatus, BadgeStyle>;

function badgeStyle(style: BadgeStyle): React.CSSProperties {
  return {
    alignItems: "center",
    background: style.background,
    border: `1px solid ${style.border}`,
    borderRadius: "999px",
    color: style.color,
    display: "inline-flex",
    fontSize: "0.8125rem",
    fontWeight: 600,
    lineHeight: 1,
    padding: "6px 10px",
    whiteSpace: "nowrap",
  };
}

export function DocumentProcessingStatusBadge({
  status,
}: {
  status: DocumentProcessingStatus;
}) {
  const label = documentProcessingStatusLabels[status];

  return (
    <span
      aria-label={`Processing status: ${label}`}
      data-status-badge-kind="processing"
      data-status-badge-value={status}
      style={badgeStyle(processingStatusStyles[status])}
    >
      {label}
    </span>
  );
}

export function DocumentStorageStatusBadge({ status }: { status: DocumentStorageStatus }) {
  const label = documentStorageStatusLabels[status];

  return (
    <span
      aria-label={`Storage status: ${label}`}
      data-status-badge-kind="storage"
      data-status-badge-value={status}
      style={badgeStyle(storageStatusStyles[status])}
    >
      {label}
    </span>
  );
}
