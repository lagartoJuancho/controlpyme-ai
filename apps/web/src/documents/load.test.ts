// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMovement,
  discardReview,
  linkReview,
  loadDocumentAccounts,
  loadDocumentCustomers,
  loadDocumentSession,
  loadDocuments,
  loadPendingReviews,
  uploadDocument,
} from "./load.js";
import type { MovementInput, UploadInput } from "./types.js";

const REVIEW = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SUBJECT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PARTY = "55555555-5555-4555-8555-555555555555";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";

describe("document requests", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the session and the lists", async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path === "/auth/me") {
        return json(200, { role: "OPERATOR", csrfToken: "csrf" });
      }
      if (path === "/documents") {
        return json(401, {});
      }
      if (path === "/documents/reviews") {
        return json(403, {});
      }
      if (path === "/catalog/customers") {
        return json(500, {});
      }
      if (path === "/catalog/accounts") {
        return json(200, []);
      }
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(loadDocumentSession()).resolves.toEqual({
      status: "ready",
      role: "OPERATOR",
      csrfToken: "csrf",
    });
    await expect(loadDocuments()).resolves.toEqual({ status: "unauthorized" });
    await expect(loadPendingReviews()).resolves.toEqual({ status: "forbidden" });
    await expect(loadDocumentCustomers()).resolves.toEqual({ status: "error" });
    await expect(loadDocumentAccounts()).resolves.toEqual({ status: "ok", data: [] });
    for (const role of ["ADMIN", "OWNER", "SELLER"] as const) {
      fetchMock.mockResolvedValueOnce(json(200, { role, csrfToken: "csrf" }));
      await expect(loadDocumentSession()).resolves.toMatchObject({ status: "ready", role });
    }
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(loadDocuments()).resolves.toEqual({ status: "error" });
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(loadDocumentSession()).resolves.toEqual({ status: "hidden" });
    fetchMock.mockResolvedValueOnce(json(200, { role: "guest", csrfToken: "csrf" }));
    await expect(loadDocumentSession()).resolves.toEqual({ status: "hidden" });
  });

  it("uploads with or without a subject and maps the status", async () => {
    const seen: Array<{ path: string; headers: Headers; body: FormData | string }> = [];
    vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
      seen.push({
        path,
        headers: new Headers(init.headers),
        body: init.body as FormData | string,
      });
      const statuses = [200, 400, 409, 413, 403, 500];
      return json(statuses[seen.length - 1] ?? 500, {});
    });
    const file = new File([new Uint8Array([1])], "factura.pdf", { type: "application/pdf" });
    const input: UploadInput = {
      documentId: SUBJECT,
      blobId: ACCOUNT,
      idempotencyKey: "upload-1",
      filename: "factura.pdf",
      mediaType: "application/pdf",
      file,
      classification: "invoice",
      subjectType: "sale",
      subjectId: PARTY,
    };
    await expect(uploadDocument("csrf", input)).resolves.toBe("ok");
    const sent = seen[0]?.body;
    expect(sent).toBeInstanceOf(FormData);
    expect((sent as FormData).get("subjectType")).toBe("sale");
    expect(seen[0]?.headers.get("idempotency-key")).toBe("upload-1");
    expect(seen[0]?.headers.get("content-type")).toBeNull();
    await expect(uploadDocument("csrf", { ...input, subjectType: undefined })).resolves.toBe(
      "invalid",
    );
    await expect(uploadDocument("csrf", input)).resolves.toBe("conflict");
    await expect(uploadDocument("csrf", input)).resolves.toBe("too-large");
    await expect(uploadDocument("csrf", input)).resolves.toBe("forbidden");
    await expect(uploadDocument("csrf", input)).resolves.toBe("error");
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    await expect(uploadDocument("csrf", input)).resolves.toBe("error");
  });

  it("builds a movement for each operation and links or discards", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", async (_path: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return json(200, {});
    });
    const base: MovementInput = {
      idempotencyKey: "move-1",
      kind: "sale",
      linkId: ACCOUNT,
      subjectId: SUBJECT,
      customerPartyId: PARTY,
      sellerPartyId: PARTY,
      supplierPartyId: PARTY,
      financialAccountId: ACCOUNT,
      description: "Mesada",
      operationDate: "2026-12-09",
      dueDate: "2026-12-20",
      expectedDate: "2026-12-20",
      amountMinor: "100000",
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      invoiceKind: "C",
    };
    await createMovement("csrf", REVIEW, base);
    await createMovement("csrf", REVIEW, { ...base, kind: "sale_proposal", linkId: undefined });
    await createMovement("csrf", REVIEW, { ...base, kind: "expense" });
    await createMovement("csrf", REVIEW, { ...base, kind: "expense", invoiceKind: "A" });
    await createMovement("csrf", REVIEW, { ...base, kind: "collection" });
    await createMovement("csrf", REVIEW, { ...base, kind: "payment" });
    await linkReview("csrf", REVIEW, {
      idempotencyKey: "link-1",
      linkId: ACCOUNT,
      subjectType: "expense",
      subjectId: SUBJECT,
    });
    await discardReview("csrf", REVIEW, "discard-1");
    expect(bodies[0]).toMatchObject({ kind: "sale", linkId: ACCOUNT, sale: { saleId: SUBJECT } });
    expect(bodies[1]).toMatchObject({
      kind: "sale_proposal",
      proposal: { proposalId: SUBJECT },
    });
    expect(bodies[1]).not.toHaveProperty("linkId");
    expect(bodies[2]).toMatchObject({
      kind: "expense",
      expense: { invoiceKind: "C", totalAmountMinor: "100000" },
    });
    expect(bodies[3]).toMatchObject({
      kind: "expense",
      expense: { invoiceKind: "A", netAmountMinor: "100000", vatAmountMinor: "21000" },
    });
    expect(bodies[4]).toMatchObject({
      kind: "collection",
      collection: { allocations: [], collectionId: SUBJECT },
    });
    expect(bodies[5]).toMatchObject({
      kind: "payment",
      payment: { allocations: [], paymentId: SUBJECT },
    });
    expect(bodies[6]).toEqual({
      linkId: ACCOUNT,
      subjectType: "expense",
      subjectId: SUBJECT,
    });
    expect(bodies[7]).toEqual({});
  });
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}
