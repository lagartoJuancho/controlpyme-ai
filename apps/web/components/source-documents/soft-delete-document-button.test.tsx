import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  SOFT_DELETE_CONFIRMATION_MESSAGE,
  SoftDeleteDocumentButtonView,
  runSoftDeleteDocumentAction,
} from "./soft-delete-document-button";

const SOURCE_DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";
const API_BASE_URL = "https://api.example.test/";

type ButtonElement = React.ReactElement<{
  children?: React.ReactNode;
  onClick?: () => void;
}>;

function findButton(node: React.ReactNode): ButtonElement {
  if (!React.isValidElement(node)) {
    throw new Error("button_not_found");
  }

  if (node.type === "button") {
    return node as ButtonElement;
  }

  const children = (node.props as { children?: React.ReactNode }).children;
  const childNodes = React.Children.toArray(children);

  for (const childNode of childNodes) {
    if (!React.isValidElement(childNode)) {
      continue;
    }

    try {
      return findButton(childNode);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "button_not_found") {
        throw error;
      }
    }
  }

  throw new Error("button_not_found");
}

function buildActionRecorder({
  confirmResult,
  fetchResult,
}: {
  confirmResult: boolean;
  fetchResult?: Response | Error;
}) {
  const confirmMessages: string[] = [];
  const fetchCalls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const historyPushes: string[] = [];
  const loadingStates: boolean[] = [];
  const messages: Array<string | null> = [];
  let refreshCount = 0;

  return {
    confirmMessages,
    fetchCalls,
    historyPushes,
    loadingStates,
    messages,
    refreshCount: () => refreshCount,
    options: {
      apiBaseUrl: API_BASE_URL,
      confirmDelete: (message: string) => {
        confirmMessages.push(message);
        return confirmResult;
      },
      fetchDocument: async (input: RequestInfo | URL, init?: RequestInit) => {
        fetchCalls.push({ input, init });
        if (fetchResult instanceof Error) {
          throw fetchResult;
        }
        return fetchResult ?? ({ ok: true } as Response);
      },
      navigateToHistory: () => {
        historyPushes.push("/workspace/upload");
      },
      refreshDocumentView: () => {
        refreshCount += 1;
      },
      setIsDeleting: (isDeleting: boolean) => {
        loadingStates.push(isDeleting);
      },
      setMessage: (message: string | null) => {
        messages.push(message);
      },
      sourceDocumentId: SOURCE_DOCUMENT_ID,
    },
  };
}

test("renders soft delete action and warning copy", () => {
  const html = renderToStaticMarkup(
    <SoftDeleteDocumentButtonView isDeleting={false} message={null} onSoftDelete={() => {}} />,
  );

  assert.match(html, /Eliminar referencia/);
  assert.match(html, /Original stored evidence is not deleted/);
  assert.match(SOFT_DELETE_CONFIRMATION_MESSAGE, /no eliminará la evidencia original almacenada/);
});

test("clicking the soft delete button invokes the action handler", () => {
  let clicked = false;
  const element = SoftDeleteDocumentButtonView({
    isDeleting: false,
    message: null,
    onSoftDelete: () => {
      clicked = true;
    },
  });

  const button = findButton(element);
  button.props.onClick?.();

  assert.equal(clicked, true);
});

test("renders the soft delete button disabled while deleting", () => {
  const html = renderToStaticMarkup(
    <SoftDeleteDocumentButtonView isDeleting={true} message={null} onSoftDelete={() => {}} />,
  );

  assert.match(html, /disabled/);
  assert.match(html, /Deleting reference/);
});

test("does not call the soft delete endpoint when confirmation is cancelled", async () => {
  const recorder = buildActionRecorder({ confirmResult: false });

  await runSoftDeleteDocumentAction(recorder.options);

  assert.deepEqual(recorder.confirmMessages, [SOFT_DELETE_CONFIRMATION_MESSAGE]);
  assert.deepEqual(recorder.fetchCalls, []);
  assert.deepEqual(recorder.historyPushes, []);
  assert.deepEqual(recorder.loadingStates, []);
});

test("calls the soft delete endpoint and redirects on success", async () => {
  const recorder = buildActionRecorder({ confirmResult: true });

  await runSoftDeleteDocumentAction(recorder.options);

  assert.deepEqual(recorder.confirmMessages, [SOFT_DELETE_CONFIRMATION_MESSAGE]);
  assert.equal(
    recorder.fetchCalls[0]?.input,
    `https://api.example.test/source-documents/${SOURCE_DOCUMENT_ID}`,
  );
  assert.deepEqual(recorder.fetchCalls[0]?.init, {
    body: JSON.stringify({ deletionReason: null }),
    headers: {
      "Content-Type": "application/json",
    },
    method: "DELETE",
  });
  assert.deepEqual(recorder.historyPushes, ["/workspace/upload"]);
  assert.equal(recorder.refreshCount(), 1);
  assert.deepEqual(recorder.messages, [null]);
  assert.deepEqual(recorder.loadingStates, [true, false]);
});

test("shows an error and does not redirect when the soft delete response fails", async () => {
  const recorder = buildActionRecorder({
    confirmResult: true,
    fetchResult: { ok: false } as Response,
  });

  await runSoftDeleteDocumentAction(recorder.options);

  assert.deepEqual(recorder.historyPushes, []);
  assert.equal(recorder.refreshCount(), 0);
  assert.deepEqual(recorder.messages, [null, "Document reference could not be deleted."]);
  assert.deepEqual(recorder.loadingStates, [true, false]);
});

test("shows an error and does not redirect when the soft delete request fails", async () => {
  const recorder = buildActionRecorder({
    confirmResult: true,
    fetchResult: new Error("network_failure"),
  });

  await runSoftDeleteDocumentAction(recorder.options);

  assert.deepEqual(recorder.historyPushes, []);
  assert.equal(recorder.refreshCount(), 0);
  assert.deepEqual(recorder.messages, [null, "Document reference deletion failed."]);
  assert.deepEqual(recorder.loadingStates, [true, false]);
});
