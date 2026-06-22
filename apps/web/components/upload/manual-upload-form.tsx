"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";

import type { SelectedFile, UploadState } from "../../lib/upload/types";

function formatFileSize(sizeInBytes: number): string {
  if (sizeInBytes < 1024) {
    return `${sizeInBytes} B`;
  }

  if (sizeInBytes < 1024 * 1024) {
    return `${(sizeInBytes / 1024).toFixed(1)} KB`;
  }

  return `${(sizeInBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ManualUploadForm() {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [uploadState, setUploadState] = useState<UploadState>("idle");

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      setSelectedFile(null);
      setUploadState("idle");
      return;
    }

    setSelectedFile({
      name: file.name,
      sizeInBytes: file.size,
      type: file.type || "Unknown type",
    });
    setUploadState("idle");
  }

  function handleUploadClick() {
    if (!selectedFile) {
      setUploadState("error");
      return;
    }

    setUploadState("loading");

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      setUploadState("success");
    }, 700);
  }

  const statusMessage = {
    idle: "Select one evidence file to prepare a future upload.",
    loading: "Simulating local upload flow. No file is being sent anywhere.",
    success: "Local simulation complete. Future tasks will replace this with real upload.",
    error: "Select a file before starting the local upload simulation.",
  } satisfies Record<UploadState, string>;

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
          This is a UI-only simulation. It does not upload, store, process, or persist the file.
        </p>
      </div>

      <label style={{ display: "grid", gap: "8px" }}>
        <span style={{ fontWeight: 600 }}>Evidence file</span>
        <input
          accept=".pdf,image/*,.csv,.txt"
          aria-describedby="selected-file-summary"
          onChange={handleFileChange}
          type="file"
        />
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
              <dd style={{ margin: 0 }}>{formatFileSize(selectedFile.sizeInBytes)}</dd>
            </div>
            <div>
              <dt style={{ color: "#64748b" }}>Browser-reported type</dt>
              <dd style={{ margin: 0 }}>{selectedFile.type}</dd>
            </div>
          </dl>
        ) : (
          <p style={{ color: "#64748b", margin: 0 }}>No file selected yet.</p>
        )}
      </div>

      <button disabled={uploadState === "loading"} onClick={handleUploadClick} type="button">
        {uploadState === "loading" ? "Preparing..." : "Upload"}
      </button>

      <p
        aria-live="polite"
        style={{
          color: uploadState === "error" ? "#b91c1c" : uploadState === "success" ? "#047857" : "#475569",
          margin: 0,
        }}
      >
        {statusMessage[uploadState]}
      </p>
    </section>
  );
}
