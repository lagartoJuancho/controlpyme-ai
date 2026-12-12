import { describe, expect, it, vi } from "vitest";
import type { CatalogRead, ExtractionDraft } from "@controlpyme/persistence";
import { processNextExtraction } from "./worker.js";
import type { AiExtractionSettings } from "./hybrid.js";

const ai = {
  enabled: true,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  timeoutMs: 1000,
} satisfies AiExtractionSettings;

describe("extraction worker", () => {
  it("returns without writing when no document is waiting", async () => {
    const save = vi.fn();
    const catalog = {
      claimDocumentExtraction: async () => null,
      saveDocumentExtraction: save,
    } as unknown as CatalogRead;
    await expect(processNextExtraction(catalog, ai)).resolves.toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("stores a failed proposal when the file cannot be read and confirms nothing", async () => {
    const saved: ExtractionDraft[] = [];
    const catalog = {
      claimDocumentExtraction: async () => ({
        workspaceId: "workspace",
        documentId: "document",
        processingAttempts: 1,
      }),
      readDocumentFile: async () => {
        throw new Error("missing blob");
      },
      saveDocumentExtraction: async (input: { draft: ExtractionDraft }) => {
        saved.push(input.draft);
      },
    } as unknown as CatalogRead;
    await expect(processNextExtraction(catalog, ai)).resolves.toBe(true);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ status: "failed", errorCode: "extraction_failed" });
  });
});
