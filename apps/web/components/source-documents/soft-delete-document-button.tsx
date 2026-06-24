"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { normalizeApiBaseUrl } from "../../lib/source-documents/evidence-access";
import { buildSourceDocumentSoftDeleteEndpoint } from "../../lib/source-documents/soft-delete";

const SOFT_DELETE_CONFIRMATION_MESSAGE =
  "Esto ocultará la referencia documental en la aplicación, pero no eliminará la evidencia original almacenada.";

type SoftDeleteDocumentButtonProps = {
  apiBaseUrl: string | null;
  sourceDocumentId: string;
};

type SoftDeleteDocumentButtonViewProps = {
  isDeleting: boolean;
  message: string | null;
  onSoftDelete: () => void;
};

export function SoftDeleteDocumentButton({
  apiBaseUrl,
  sourceDocumentId,
}: SoftDeleteDocumentButtonProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);

  async function handleSoftDelete() {
    if (!normalizedApiBaseUrl) {
      setMessage("Document API is not configured in this environment.");
      return;
    }

    if (!window.confirm(SOFT_DELETE_CONFIRMATION_MESSAGE)) {
      return;
    }

    setIsDeleting(true);
    setMessage(null);

    try {
      const response = await fetch(
        buildSourceDocumentSoftDeleteEndpoint(normalizedApiBaseUrl, sourceDocumentId),
        {
          body: JSON.stringify({ deletionReason: null }),
          headers: {
            "Content-Type": "application/json",
          },
          method: "DELETE",
        },
      );

      if (!response.ok) {
        setMessage("Document reference could not be deleted.");
        return;
      }

      router.push("/workspace/upload");
      router.refresh();
    } catch {
      setMessage("Document reference deletion failed.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <SoftDeleteDocumentButtonView
      isDeleting={isDeleting}
      message={message}
      onSoftDelete={handleSoftDelete}
    />
  );
}

export function SoftDeleteDocumentButtonView({
  isDeleting,
  message,
  onSoftDelete,
}: SoftDeleteDocumentButtonViewProps) {
  return (
    <section
      aria-labelledby="soft-delete-document-title"
      style={{
        background: "#fff7ed",
        border: "1px solid #fed7aa",
        borderRadius: "16px",
        display: "grid",
        gap: "12px",
        maxWidth: "920px",
        padding: "20px",
      }}
    >
      <div>
        <h2 id="soft-delete-document-title" style={{ fontSize: "1.1rem", margin: 0 }}>
          Delete document reference
        </h2>
        <p style={{ color: "#9a3412", margin: "8px 0 0" }}>
          This hides the document reference from normal app flows. Original stored evidence is not
          deleted.
        </p>
      </div>

      <button disabled={isDeleting} onClick={onSoftDelete} type="button">
        {isDeleting ? "Deleting reference..." : "Eliminar referencia"}
      </button>

      {message ? (
        <p aria-live="polite" style={{ color: "#9a3412", margin: 0 }}>
          {message}
        </p>
      ) : null}
    </section>
  );
}

export { SOFT_DELETE_CONFIRMATION_MESSAGE };
