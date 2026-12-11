import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  discardDocumentReview,
  DocumentIntakeError,
  DocumentNotFoundError,
  linkDocumentReview,
  listDocuments,
  listPendingDocumentReviews,
  MAX_DOCUMENT_BYTES,
  readDocumentFile,
  receiveDocument,
} from "./document-intake.js";
import { LocalDiskBlobStore, storageKey } from "./storage.js";

const harness = vi.hoisted(() => ({
  role: "ADMIN",
  sellerMatch: true,
  priorDocumentId: null as string | null,
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
}));

vi.mock("./tenant-db-context.js", () => ({
  withTenantDbContext: async (
    _pool: unknown,
    _options: unknown,
    fn: (client: NonNullable<(typeof harness)["client"]>) => Promise<unknown>,
  ) => {
    if (harness.client === null) {
      throw new Error("missing scripted client");
    }
    return fn(harness.client);
  },
}));

const migration = readFileSync(
  new URL("../migrations/0014_document_intake.sql", import.meta.url),
  "utf8",
);
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const pdf = new Uint8Array(Buffer.from("%PDF-1.4\n"));

describe("document intake migration", () => {
  it("forces workspace RLS and keeps bytes out of PostgreSQL", () => {
    for (const table of [
      '"documents"."stored_blob"',
      '"documents"."document"',
      '"documents"."document_sale_link"',
      '"documents"."document_expense_link"',
      '"documents"."document_collection_link"',
      '"documents"."document_payment_link"',
      '"documents"."review_item"',
    ]) {
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain("sha256");
    expect(migration).toContain("ai_proposal");
    expect(migration.toLowerCase()).not.toContain("bytea");
    expect(migration.toLowerCase()).not.toContain("aws");
  });
});

describe("document commands", () => {
  beforeEach(() => {
    harness.role = "ADMIN";
    harness.sellerMatch = true;
    harness.priorDocumentId = null;
    harness.client = {
      query: async (text: string) => {
        if (text.includes("AS review_status")) {
          return {
            rowCount: 1,
            rows: [
              {
                document_id: "00000000-0000-4000-8000-000000000080",
                original_filename: "factura.pdf",
                classification: "invoice",
                detected_media_type: "application/pdf",
                byte_size: "12",
                link_status: "unlinked",
                actor_user_id: actorId,
                received_at: "2026-12-09 12:00:00+00",
                duplicate_of_document_id: null,
                review_item_id: "00000000-0000-4000-8000-000000000084",
                review_status: "pending",
              },
            ],
          };
        }
        if (text.includes("storage_key")) {
          return {
            rowCount: 1,
            rows: [
              {
                storage_key: storageKey(workspaceId, "a".repeat(64)),
                detected_media_type: "application/pdf",
                original_filename: "factura.pdf",
              },
            ],
          };
        }
        if (text.includes("access.membership")) {
          return { rowCount: 1, rows: [{ role: harness.role }] };
        }
        if (text.includes("FROM sales.sale")) {
          return { rowCount: 1, rows: [{ seller_party_id: "seller-party" }] };
        }
        if (text.includes("FROM expenses.expense") || text.includes("FROM treasury.collection")) {
          return { rowCount: 1, rows: [{ seller_party_id: null }] };
        }
        if (text.includes("FROM parties.seller")) {
          return { rowCount: harness.sellerMatch ? 1 : 0, rows: [] };
        }
        if (text.includes("FROM documents.stored_blob")) {
          return { rowCount: 1, rows: [{ id: "00000000-0000-4000-8000-000000000081" }] };
        }
        if (text.includes("stored_blob_id = $2")) {
          return {
            rowCount: harness.priorDocumentId === null ? 0 : 1,
            rows: harness.priorDocumentId === null ? [] : [{ id: harness.priorDocumentId }],
          };
        }
        if (text.includes("blob.sha256")) {
          return {
            rowCount: 1,
            rows: [
              {
                review_item_id: "review-1",
                document_id: "00000000-0000-4000-8000-000000000080",
                source: "ai_proposal",
                classification: "invoice",
                original_filename: "factura.pdf",
                sha256: "a".repeat(64),
                byte_size: "12",
                duplicate_of_document_id: null,
                processing_status: "processed",
                extractor_kind: null,
                model_name: null,
                document_kind: null,
                extraction_status: null,
                error_code: null,
                extracted_json: null,
                conflicts_json: null,
                suggested_party_id: null,
              },
            ],
          };
        }
        if (text.includes("FROM documents.review_item")) {
          return {
            rowCount: 1,
            rows: [
              { document_id: "00000000-0000-4000-8000-000000000080", link_status: "unlinked" },
            ],
          };
        }
        return { rowCount: 1, rows: [] };
      },
    };
  });

  it("opens a human review item and records a duplicate receipt", async () => {
    const root = await mkdtemp(join(tmpdir(), "cpy-doc-cmd-"));
    try {
      const created = await receiveDocument(
        {} as pg.Pool,
        receipt(new LocalDiskBlobStore(root), {}),
      );
      expect(created.result).toMatchObject({
        linkStatus: "unlinked",
        financialMovementCreated: false,
        duplicateOfDocumentId: null,
      });
      expect(created.result.reviewItemId).not.toBeNull();
      harness.priorDocumentId = created.result.documentId;
      const duplicate = await receiveDocument(
        {} as pg.Pool,
        receipt(new LocalDiskBlobStore(root), {
          documentId: "00000000-0000-4000-8000-000000000082",
          idempotencyKey: "doc-2",
        }),
      );
      expect(duplicate.result.duplicateOfDocumentId).toBe(created.result.documentId);
      expect(duplicate.result.storedBlobId).toBe(created.result.storedBlobId);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("lets a seller attach only their own sale", async () => {
    const root = await mkdtemp(join(tmpdir(), "cpy-doc-seller-"));
    try {
      harness.role = "SELLER";
      const storage = new LocalDiskBlobStore(root);
      const linked = await receiveDocument(
        {} as pg.Pool,
        receipt(storage, {
          idempotencyKey: "own-sale",
          subject: { type: "sale", id: "00000000-0000-4000-8000-000000000090" },
        }),
      );
      expect(linked.result).toMatchObject({
        linkStatus: "linked",
        reviewItemId: null,
        financialMovementCreated: false,
      });
      harness.sellerMatch = false;
      await expect(
        receiveDocument(
          {} as pg.Pool,
          receipt(storage, {
            documentId: "00000000-0000-4000-8000-000000000083",
            idempotencyKey: "other-sale",
            subject: { type: "sale", id: "00000000-0000-4000-8000-000000000091" },
          }),
        ),
      ).rejects.toBeInstanceOf(DocumentIntakeError);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("links and discards a pending review without creating a movement", async () => {
    const linked = await linkDocumentReview({} as pg.Pool, {
      workspaceId,
      actorId,
      idempotencyKey: "link-1",
      commandId: "00000000-0000-4000-8000-000000000012",
      correlationId: "00000000-0000-4000-8000-000000000013",
      reviewItemId: "00000000-0000-4000-8000-000000000084",
      linkId: "00000000-0000-4000-8000-000000000085",
      subject: { type: "expense", id: "00000000-0000-4000-8000-000000000092" },
    });
    expect(linked.result).toMatchObject({ status: "linked", financialMovementCreated: false });
    const discarded = await discardDocumentReview({} as pg.Pool, {
      workspaceId,
      actorId,
      idempotencyKey: "discard-1",
      commandId: "00000000-0000-4000-8000-000000000014",
      correlationId: "00000000-0000-4000-8000-000000000015",
      reviewItemId: "00000000-0000-4000-8000-000000000086",
    });
    expect(discarded.result).toMatchObject({ status: "discarded", bytesRetained: true });
    const pending = await listPendingDocumentReviews({} as pg.Pool, workspaceId);
    expect(pending[0]).toMatchObject({ source: "ai_proposal", originalFilename: "factura.pdf" });
    const listed = await listDocuments({} as pg.Pool, workspaceId, actorId);
    expect(listed[0]).toMatchObject({
      originalFilename: "factura.pdf",
      actorUserId: actorId,
      reviewStatus: "pending",
    });
    const root = await mkdtemp(join(tmpdir(), "cpy-doc-read-"));
    try {
      const storage = new LocalDiskBlobStore(root);
      const key = storageKey(workspaceId, "a".repeat(64));
      await storage.putImmutable(key, pdf);
      const file = await readDocumentFile(
        {} as pg.Pool,
        storage,
        workspaceId,
        listed[0]!.documentId,
        actorId,
      );
      expect(file.mediaType).toBe("application/pdf");
      expect(Buffer.from(file.bytes).subarray(0, 5).toString()).toBe("%PDF-");
      harness.client = {
        query: async () => ({ rowCount: 0, rows: [] }),
      };
      await expect(
        readDocumentFile({} as pg.Pool, storage, workspaceId, listed[0]!.documentId, actorId),
      ).rejects.toBeInstanceOf(DocumentNotFoundError);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("document bytes", () => {
  it("rejects a mismatched type and an oversized file before storing", async () => {
    const storage = new LocalDiskBlobStore(await mkdtemp(join(tmpdir(), "cpy-doc-")));
    const pool = { connect: () => Promise.reject(new Error("database")) } as unknown as pg.Pool;
    await expect(
      receiveDocument(pool, receipt(storage, { declaredMediaType: "image/jpeg" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    const oversized = new Uint8Array(MAX_DOCUMENT_BYTES + 1);
    oversized.set(pdf);
    await expect(
      receiveDocument(pool, receipt(storage, { bytes: oversized })),
    ).rejects.toBeInstanceOf(CommandInputError);
  });

  it("does not overwrite bytes that are already stored", async () => {
    const root = await mkdtemp(join(tmpdir(), "cpy-blob-"));
    try {
      const storage = new LocalDiskBlobStore(root);
      const key = storageKey(workspaceId, "a".repeat(64));
      await expect(storage.putImmutable(key, pdf)).resolves.toBe("created");
      await expect(storage.putImmutable(key, pdf)).resolves.toBe("present");
      await expect(storage.read(key)).resolves.toEqual(pdf);
      await expect(storage.read(storageKey(workspaceId, "b".repeat(64)))).rejects.toThrow(
        /missing/,
      );
      await expect(storage.putImmutable(key, new Uint8Array([1, 2, 3]))).rejects.toThrow(/match/);
      const stored = await readFile(join(root, workspaceId, "a".repeat(64)));
      expect(Buffer.from(stored).subarray(0, 5).toString()).toBe("%PDF-");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

function receipt(
  storage: LocalDiskBlobStore,
  overrides: {
    declaredMediaType?: string;
    bytes?: Uint8Array;
    documentId?: string;
    idempotencyKey?: string;
    subject?: { type: "sale" | "expense" | "collection" | "payment"; id: string };
  },
) {
  return {
    workspaceId,
    actorId,
    idempotencyKey: overrides.idempotencyKey ?? "doc-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    documentId: overrides.documentId ?? "00000000-0000-4000-8000-000000000080",
    blobId: "00000000-0000-4000-8000-000000000081",
    originalFilename: "factura.pdf",
    declaredMediaType: overrides.declaredMediaType ?? "application/pdf",
    classification: "invoice",
    bytes: overrides.bytes ?? pdf,
    storage,
    ...(overrides.subject === undefined ? {} : { subject: overrides.subject }),
  };
}
