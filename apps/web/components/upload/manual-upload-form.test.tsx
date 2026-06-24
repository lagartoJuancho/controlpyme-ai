import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ManualUploadFormView,
  runManualUploadAction,
} from "./manual-upload-form";
import type { ManualEvidenceUploadResult } from "../../lib/upload/evidence-upload";

const file = new File(["pdf bytes"], "factura-a.pdf", { type: "application/pdf" });

function noop() {}

function renderFormView({
  selectedFile = null,
  uploadState = "idle",
  statusMessage = "Select one evidence file to upload.",
}: {
  selectedFile?: File | null;
  uploadState?: "idle" | "loading" | "success" | "error";
  statusMessage?: string;
} = {}) {
  return renderToStaticMarkup(
    <ManualUploadFormView
      evidenceTypeHint="invoice"
      onEvidenceTypeChange={noop}
      onFileChange={noop}
      onUpload={noop}
      selectedFile={selectedFile}
      statusMessage={statusMessage}
      uploadState={uploadState}
    />,
  );
}

function buildActionRecorder() {
  const states: string[] = [];
  const messages: string[] = [];
  let cleared = false;
  let refreshed = false;
  let uploadCalled = false;

  return {
    clearSelection: () => {
      cleared = true;
    },
    cleared: () => cleared,
    messages,
    refreshHistory: () => {
      refreshed = true;
    },
    refreshed: () => refreshed,
    setStatusMessage: (message: string) => {
      messages.push(message);
    },
    setUploadState: (uploadState: "idle" | "loading" | "success" | "error") => {
      states.push(uploadState);
    },
    states,
    uploadCalled: () => uploadCalled,
    uploadEvidence: async (): Promise<ManualEvidenceUploadResult> => {
      uploadCalled = true;
      return {
        sourceDocument: {
          company_id: "company-id",
          content_type: "application/pdf",
          evidence_type_hint: "invoice",
          file_size_bytes: file.size,
          id: "source-document-id",
          original_filename: file.name,
          processing_status: "stored",
          received_at: "2026-06-24T11:36:50Z",
          source_channel: "manual_upload",
          storage_status: "stored",
          uploaded_by_user_id: "user-id",
        },
        status: "success" as const,
      };
    },
  };
}

test("renders manual upload form without simulation copy", () => {
  const html = renderFormView();

  assert.match(html, /Upload one evidence file/);
  assert.doesNotMatch(html, /UI-only simulation/);
  assert.doesNotMatch(html, /Local simulation/);
});

test("renders selected file metadata and evidence type selector", () => {
  const html = renderFormView({ selectedFile: file });

  assert.match(html, /factura-a\.pdf/);
  assert.match(html, /9 B/);
  assert.match(html, /application\/pdf/);
  assert.match(html, /Facturas/);
});

test("renders upload button disabled while loading", () => {
  const html = renderFormView({
    statusMessage: "Uploading evidence and storing the original file...",
    uploadState: "loading",
  });

  assert.match(html, /disabled/);
  assert.match(html, /Uploading\.\.\./);
});

test("does not call upload when no file is selected", async () => {
  const recorder = buildActionRecorder();

  await runManualUploadAction({
    apiBaseUrl: "https://api.example.test",
    clearSelection: recorder.clearSelection,
    evidenceTypeHint: "invoice",
    file: null,
    refreshHistory: recorder.refreshHistory,
    setStatusMessage: recorder.setStatusMessage,
    setUploadState: recorder.setUploadState,
    uploadEvidence: recorder.uploadEvidence,
  });

  assert.equal(recorder.uploadCalled(), false);
  assert.deepEqual(recorder.states, ["error"]);
  assert.deepEqual(recorder.messages, ["Select a file before uploading evidence."]);
  assert.equal(recorder.refreshed(), false);
});

test("uploads evidence, refreshes history, and clears selection on success", async () => {
  const recorder = buildActionRecorder();

  await runManualUploadAction({
    apiBaseUrl: "https://api.example.test",
    clearSelection: recorder.clearSelection,
    evidenceTypeHint: "invoice",
    file,
    refreshHistory: recorder.refreshHistory,
    setStatusMessage: recorder.setStatusMessage,
    setUploadState: recorder.setUploadState,
    uploadEvidence: recorder.uploadEvidence,
  });

  assert.equal(recorder.uploadCalled(), true);
  assert.deepEqual(recorder.states, ["loading", "success"]);
  assert.deepEqual(recorder.messages, [
    "Uploading evidence and storing the original file...",
    "Evidence uploaded and stored.",
  ]);
  assert.equal(recorder.refreshed(), true);
  assert.equal(recorder.cleared(), true);
});

test("shows backend error and does not refresh history", async () => {
  const recorder = buildActionRecorder();

  await runManualUploadAction({
    apiBaseUrl: "https://api.example.test",
    clearSelection: recorder.clearSelection,
    evidenceTypeHint: "invoice",
    file,
    refreshHistory: recorder.refreshHistory,
    setStatusMessage: recorder.setStatusMessage,
    setUploadState: recorder.setUploadState,
    uploadEvidence: async () => ({ responseStatus: 422, status: "request_failed" }),
  });

  assert.deepEqual(recorder.states, ["loading", "error"]);
  assert.deepEqual(recorder.messages, [
    "Uploading evidence and storing the original file...",
    "Evidence upload was rejected. Check file type and size.",
  ]);
  assert.equal(recorder.refreshed(), false);
  assert.equal(recorder.cleared(), false);
});

test("shows network error and does not refresh history", async () => {
  const recorder = buildActionRecorder();

  await runManualUploadAction({
    apiBaseUrl: "https://api.example.test",
    clearSelection: recorder.clearSelection,
    evidenceTypeHint: "invoice",
    file,
    refreshHistory: recorder.refreshHistory,
    setStatusMessage: recorder.setStatusMessage,
    setUploadState: recorder.setUploadState,
    uploadEvidence: async () => ({ status: "network_error" }),
  });

  assert.deepEqual(recorder.states, ["loading", "error"]);
  assert.deepEqual(recorder.messages, [
    "Uploading evidence and storing the original file...",
    "Upload could not be completed.",
  ]);
  assert.equal(recorder.refreshed(), false);
  assert.equal(recorder.cleared(), false);
});
