import { describe, expect, it } from "vitest";
import { documentBlobDirectory } from "./app.module.js";

describe("document blob directory", () => {
  it("keeps the local default and accepts an explicit directory", () => {
    expect(documentBlobDirectory({}, "/app")).toBe("/app/data/document-blobs");
    expect(
      documentBlobDirectory({ CPY_DOCUMENT_BLOB_DIR: "  /var/lib/controlpyme/document-blobs  " }),
    ).toBe("/var/lib/controlpyme/document-blobs");
    expect(documentBlobDirectory({ CPY_DOCUMENT_BLOB_DIR: "   " }, "/app")).toBe(
      "/app/data/document-blobs",
    );
  });
});
