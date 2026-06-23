"use client";

import React from "react";
import { useState } from "react";

import {
  buildEvidenceAccessEndpoint,
  canRequestEvidenceAccess,
  normalizeApiBaseUrl,
} from "../../lib/source-documents/evidence-access";
import type { EvidenceAccessReference } from "../../lib/source-documents/evidence-access";
import type { SourceDocumentEvidenceObject } from "../../lib/source-documents/detail";
import type { SourceDocumentDetail } from "../../lib/source-documents/detail";

type EvidenceAccessButtonProps = {
  apiBaseUrl: string | null;
  sourceDocumentId: SourceDocumentDetail["id"];
  storageStatus: SourceDocumentDetail["storageStatus"];
  evidenceObject: SourceDocumentEvidenceObject;
};

export function EvidenceAccessButton({
  apiBaseUrl,
  evidenceObject,
  sourceDocumentId,
  storageStatus,
}: EvidenceAccessButtonProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
  const isAvailable = normalizedApiBaseUrl !== null && canRequestEvidenceAccess(storageStatus);

  async function handleOpenEvidence() {
    if (!normalizedApiBaseUrl || !canRequestEvidenceAccess(storageStatus)) {
      return;
    }

    setIsRequesting(true);
    setMessage(null);

    try {
      const response = await fetch(
        buildEvidenceAccessEndpoint(normalizedApiBaseUrl, sourceDocumentId, evidenceObject.id),
        {
          method: "POST",
        },
      );

      if (!response.ok) {
        setMessage("Evidence access is temporarily unavailable.");
        return;
      }

      const accessReference = (await response.json()) as EvidenceAccessReference;
      if (!accessReference.available || !accessReference.url) {
        setMessage("Evidence access is not available for this object yet.");
        return;
      }

      window.open(accessReference.url, "_blank", "noopener,noreferrer");
      setMessage("Secure evidence access opened in a new tab.");
    } catch {
      setMessage("Evidence access could not be requested.");
    } finally {
      setIsRequesting(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "8px" }}>
      <button disabled={!isAvailable || isRequesting} onClick={handleOpenEvidence} type="button">
        {isRequesting ? "Solicitando acceso..." : "Abrir evidencia"}
      </button>
      {!normalizedApiBaseUrl ? (
        <p style={{ color: "#92400e", margin: 0 }}>
          Evidence access API is not configured in this environment.
        </p>
      ) : null}
      {!canRequestEvidenceAccess(storageStatus) ? (
        <p style={{ color: "#64748b", margin: 0 }}>
          Evidence can be opened only after storage status is Stored.
        </p>
      ) : null}
      {message ? (
        <p aria-live="polite" style={{ color: "#475569", margin: 0 }}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
