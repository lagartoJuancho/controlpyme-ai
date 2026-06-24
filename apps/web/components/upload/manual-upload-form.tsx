"use client";

import { useRouter } from "next/navigation";
import React from "react";
import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { RefObject } from "react";

import {
  type ManualEvidenceUploadResult,
  uploadManualEvidence,
} from "../../lib/upload/evidence-upload";
import { formatFileSize } from "../../lib/upload/formatters";
import { acceptedEvidenceTypes } from "../../lib/upload/types";
import type { EvidenceType, UploadState } from "../../lib/upload/types";

const DEFAULT_EVIDENCE_TYPE_HINT: EvidenceType["id"] = "invoice";

type ManualUploadFormProps = {
  apiBaseUrl: string | null;
};

type ManualUploadFormViewProps = {
  evidenceTypeHint: EvidenceType["id"];
  fileInputRef?: RefObject<HTMLInputElement | null>;
  onEvidenceTypeChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onUpload: () => void;
  selectedFile: File | null;
  statusMessage: string;
  uploadState: UploadState;
};

type ManualUploadActionOptions = {
  apiBaseUrl: string | null;
  clearSelection: () => void;
  evidenceTypeHint: EvidenceType["id"];
  file: File | null;
  refreshHistory: () => void;
  setStatusMessage: (message: string) => void;
  setUploadState: (uploadState: UploadState) => void;
  uploadEvidence?: typeof uploadManualEvidence;
};

export async function runManualUploadAction({
  apiBaseUrl,
  clearSelection,
  evidenceTypeHint,
  file,
  refreshHistory,
  setStatusMessage,
  setUploadState,
  uploadEvidence = uploadManualEvidence,
}: ManualUploadActionOptions): Promise<void> {
  if (!file) {
    setUploadState("error");
    setStatusMessage("Select a file before uploading evidence.");
    return;
  }

  setUploadState("loading");
  setStatusMessage("Uploading evidence and storing the original file...");

  const result: ManualEvidenceUploadResult = await uploadEvidence({
    apiBaseUrl,
    evidenceTypeHint,
    file,
  });

  if (result.status === "success") {
    setUploadState("success");
    setStatusMessage("Evidence uploaded and stored.");
    clearSelection();
    refreshHistory();
    return;
  }

  setUploadState("error");
  if (result.status === "not_configured") {
    setStatusMessage("Document API is not configured in this environment.");
    return;
  }
  if (result.status === "request_failed") {
    setStatusMessage("Evidence upload was rejected. Check file type and size.");
    return;
  }
  setStatusMessage("Upload could not be completed.");
}

export function ManualUploadForm({ apiBaseUrl }: ManualUploadFormProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [evidenceTypeHint, setEvidenceTypeHint] =
    useState<EvidenceType["id"]>(DEFAULT_EVIDENCE_TYPE_HINT);
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [statusMessage, setStatusMessage] = useState("Select one evidence file to upload.");

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.target.files?.[0] ?? null);
    setUploadState("idle");
    setStatusMessage("Select one evidence file to upload.");
  }

  function handleEvidenceTypeChange(event: ChangeEvent<HTMLSelectElement>) {
    setEvidenceTypeHint(event.target.value as EvidenceType["id"]);
  }

  async function handleUploadClick() {
    await runManualUploadAction({
      apiBaseUrl,
      clearSelection: () => {
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      },
      evidenceTypeHint,
      file: selectedFile,
      refreshHistory: () => router.refresh(),
      setStatusMessage,
      setUploadState,
    });
  }

  return (
    <ManualUploadFormView
      evidenceTypeHint={evidenceTypeHint}
      fileInputRef={fileInputRef}
      onEvidenceTypeChange={handleEvidenceTypeChange}
      onFileChange={handleFileChange}
      onUpload={handleUploadClick}
      selectedFile={selectedFile}
      statusMessage={statusMessage}
      uploadState={uploadState}
    />
  );
}

export function ManualUploadFormView({
  evidenceTypeHint,
  fileInputRef,
  onEvidenceTypeChange,
  onFileChange,
  onUpload,
  selectedFile,
  statusMessage,
  uploadState,
}: ManualUploadFormViewProps) {
  return (
    <section
      aria-labelledby="manual-upload-form-title"
      style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "16px",
        display: "grid",
        gap: "20px",
        marginTop: "24px",
        maxWidth: "720px",
        padding: "24px",
      }}
    >
      <div>
        <h2 id="manual-upload-form-title" style={{ fontSize: "1.25rem", margin: 0 }}>
          Select evidence
        </h2>
        <p style={{ color: "#64748b", margin: "8px 0 0" }}>
          Upload one evidence file to register the document and store the original evidence.
        </p>
      </div>

      <label style={{ display: "grid", gap: "8px" }}>
        <span style={{ fontWeight: 600 }}>Evidence file</span>
        <input
          accept=".pdf,image/jpeg,image/png,image/webp,.csv,text/csv"
          aria-describedby="selected-file-summary"
          onChange={onFileChange}
          ref={fileInputRef}
          type="file"
        />
      </label>

      <label style={{ display: "grid", gap: "8px" }}>
        <span style={{ fontWeight: 600 }}>Evidence type</span>
        <select onChange={onEvidenceTypeChange} value={evidenceTypeHint}>
          {acceptedEvidenceTypes.map((evidenceType) => (
            <option key={evidenceType.id} value={evidenceType.id}>
              {evidenceType.label}
            </option>
          ))}
        </select>
      </label>

      <div
        id="selected-file-summary"
        style={{
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "16px",
        }}
      >
        {selectedFile ? (
          <dl style={{ display: "grid", gap: "8px", margin: 0 }}>
            <div>
              <dt style={{ color: "#64748b" }}>File name</dt>
              <dd style={{ margin: 0 }}>{selectedFile.name}</dd>
            </div>
            <div>
              <dt style={{ color: "#64748b" }}>Size</dt>
              <dd style={{ margin: 0 }}>{formatFileSize(selectedFile.size)}</dd>
            </div>
            <div>
              <dt style={{ color: "#64748b" }}>Content type</dt>
              <dd style={{ margin: 0 }}>{selectedFile.type || "Unknown type"}</dd>
            </div>
          </dl>
        ) : (
          <p style={{ color: "#64748b", margin: 0 }}>No file selected yet.</p>
        )}
      </div>

      <button disabled={uploadState === "loading"} onClick={onUpload} type="button">
        {uploadState === "loading" ? "Uploading..." : "Upload"}
      </button>

      <p
        aria-live="polite"
        style={{
          color: uploadState === "error" ? "#b91c1c" : uploadState === "success" ? "#047857" : "#475569",
          margin: 0,
        }}
      >
        {statusMessage}
      </p>
    </section>
  );
}
