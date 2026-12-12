/**
 * Background extraction. Upload returns before this runs (D-ARCH-196).
 * One claimed document at a time. A crash leaves the row processing until the
 * lease in claim_received_document expires.
 */
import {
  emptyExtractedFields,
  EXTRACTION_SCHEMA_VERSION,
  type CatalogRead,
  type ExtractionDraft,
} from "@controlpyme/persistence";
import { AI_PIPELINE_VERSION, extractReceipt, type AiExtractionSettings } from "./hybrid.js";

export type ExtractionScope = { readonly workspaceId: string; readonly documentId: string };

export function startExtractionWorker(input: {
  readonly catalog: CatalogRead;
  readonly ai: AiExtractionSettings;
  readonly intervalMs?: number;
  /** Runs after a proposal is saved. Its failure never stops the worker. */
  readonly afterSave?: (scope: ExtractionScope) => Promise<void>;
}): { stop(): void } {
  let stopped = false;
  let running = false;
  const tick = () => {
    if (stopped || running) {
      return;
    }
    running = true;
    void processNextExtraction(input.catalog, input.ai, input.afterSave)
      .catch(() => undefined)
      .finally(() => {
        running = false;
      });
  };
  const timer = setInterval(tick, input.intervalMs ?? 2000);
  timer.unref?.();
  return {
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}

export async function processNextExtraction(
  catalog: CatalogRead,
  ai: AiExtractionSettings,
  afterSave?: (scope: ExtractionScope) => Promise<void>,
): Promise<boolean> {
  const claimed = await catalog.claimDocumentExtraction();
  if (claimed === null) {
    return false;
  }
  let draft: ExtractionDraft;
  try {
    const file = await catalog.readDocumentFile(claimed.workspaceId, claimed.documentId, null);
    draft = await extractReceipt({ mediaType: file.mediaType, bytes: file.bytes, ai });
  } catch {
    draft = {
      extractorKind: "openai_compatible",
      modelName: ai.model,
      pipelineVersion: AI_PIPELINE_VERSION,
      schemaVersion: EXTRACTION_SCHEMA_VERSION,
      documentKind: "unknown",
      fields: emptyExtractedFields(),
      status: "failed",
      errorCode: "extraction_failed",
      inputTokens: null,
      outputTokens: null,
    };
  }
  await catalog.saveDocumentExtraction({
    workspaceId: claimed.workspaceId,
    documentId: claimed.documentId,
    draft,
  });
  if (afterSave !== undefined) {
    await afterSave({ workspaceId: claimed.workspaceId, documentId: claimed.documentId }).catch(
      () => undefined,
    );
  }
  return true;
}
