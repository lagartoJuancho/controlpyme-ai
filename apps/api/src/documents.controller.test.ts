import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  CommandInputError,
  DocumentIntakeError,
  DocumentNotFoundError,
  IdempotencyConflictError,
  SaleError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type DocumentLinking,
  type DocumentReception,
  type SaleConfirmation,
  type SaleProposalSubmission,
} from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { createEmptyCatalog } from "./catalog-memory.js";
import { createApiApp } from "./server.js";
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER,
  OAUTH_STATE_COOKIE,
  PKCE_COOKIE,
} from "./auth.controller.js";
import { CSRF_FORBIDDEN } from "./csrf.guard.js";
import { CATALOG_FORBIDDEN } from "./role.guard.js";
import { SESSION_COOKIE_NAME } from "./session.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const DOCUMENT = "88888888-8888-4888-8888-888888888888";
const BLOB = "99999999-9999-4999-8999-999999999999";
const REVIEW = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LINK = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SALE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CUSTOMER = "55555555-5555-4555-8555-555555555555";
const SELLER = "44444444-4444-4444-8444-444444444444";
const COMMAND = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PDF = Buffer.from("%PDF-1.4\nfactura\n");

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("documents HTTP", () => {
  afterEach(async () => {
    if (app !== undefined) {
      await app.close();
      app = undefined;
    }
    if (observability !== undefined) {
      await observability.shutdown();
      observability = undefined;
    }
  });

  it("uploads a receipt once for the same key and lets a seller read only that seller", async () => {
    const seen: Omit<DocumentReception, "storage">[] = [];
    const listed: Array<string | null> = [];
    const reads: Array<string | null> = [];
    const seller = await boot(
      "SELLER",
      catalog({
        receiveDocument: async (input) => {
          const previous = seen.find((item) => item.idempotencyKey === input.idempotencyKey);
          if (previous !== undefined && previous.documentId !== input.documentId) {
            throw new IdempotencyConflictError();
          }
          if (previous === undefined) {
            seen.push(input);
          }
          if (input.declaredMediaType === "image/jpeg") {
            throw new CommandInputError("document type does not match its bytes");
          }
          if (input.classification === "ticket") {
            throw Object.assign(new Error("duplicate"), { code: "23505" });
          }
          return {
            replayed: previous !== undefined,
            commandId: COMMAND,
            result: {
              documentId: input.documentId,
              storedBlobId: input.blobId,
              sha256: "a".repeat(64),
              byteSize: input.bytes.byteLength,
              detectedMediaType: "application/pdf",
              classification: "invoice",
              linkStatus: input.subject === undefined ? "unlinked" : "linked",
              duplicateOfDocumentId: null,
              reviewItemId: input.subject === undefined ? REVIEW : null,
              subject: input.subject ?? null,
              financialMovementCreated: false,
            },
          };
        },
        listDocuments: async (_workspaceId, actorUserId) => {
          listed.push(actorUserId);
          return [
            {
              documentId: DOCUMENT,
              originalFilename: "factura.pdf",
              classification: "invoice",
              detectedMediaType: "application/pdf",
              byteSize: String(PDF.byteLength),
              linkStatus: "unlinked",
              actorUserId: USER,
              receivedAt: "2026-12-09 12:00:00+00",
              duplicateOfDocumentId: null,
              reviewItemId: REVIEW,
              reviewStatus: "pending",
            },
          ];
        },
        readDocumentFile: async (_workspaceId, documentId, actorUserId) => {
          reads.push(actorUserId);
          if (documentId === BLOB) {
            throw new Error("database is down");
          }
          if (documentId !== DOCUMENT) {
            throw new DocumentNotFoundError();
          }
          return {
            documentId,
            originalFilename: 'factura "año".pdf',
            mediaType: "application/pdf",
            bytes: PDF,
          };
        },
      }),
    );
    const headers = writeHeaders(seller);
    const body = uploadBody();

    const missingKey = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...body.headers, "idempotency-key": "" },
      payload: body.payload,
    });
    expect(missingKey.statusCode).toBe(400);

    const missingCsrf = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${seller.session}`,
        "idempotency-key": "doc-1",
        ...body.headers,
      },
      payload: body.payload,
    });
    expect(missingCsrf.statusCode).toBe(403);
    expect(missingCsrf.json()).toEqual(CSRF_FORBIDDEN);

    const created = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...body.headers, "idempotency-key": "doc-1" },
      payload: body.payload,
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      document: { documentId: DOCUMENT, financialMovementCreated: false, linkStatus: "unlinked" },
    });
    expect(seen[0]).toMatchObject({
      workspaceId: WORKSPACE,
      actorId: USER,
      idempotencyKey: "doc-1",
      originalFilename: "factura.pdf",
    });

    const replayed = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...body.headers, "idempotency-key": "doc-1" },
      payload: body.payload,
    });
    expect(replayed.statusCode).toBe(200);
    expect(replayed.json()).toMatchObject({ replayed: true });
    expect(seen).toHaveLength(1);

    const mismatch = uploadBody({ type: "image/jpeg" });
    const rejected = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...mismatch.headers, "idempotency-key": "doc-2" },
      payload: mismatch.payload,
    });
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json()).toEqual({ error: "Revisá los datos." });

    const huge = uploadBody({ file: Buffer.alloc(10 * 1024 * 1024 + 1, 0x25) });
    const tooLarge = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...huge.headers, "idempotency-key": "doc-3" },
      payload: huge.payload,
    });
    expect(tooLarge.statusCode).toBe(413);
    expect(tooLarge.json()).toEqual({ error: "El archivo supera el tamaño permitido." });

    const list = await seller.http.inject({
      method: "GET",
      url: "/documents",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(list.statusCode).toBe(200);
    expect(listed).toEqual([USER]);

    const download = await seller.http.inject({
      method: "GET",
      url: `/documents/${DOCUMENT}/file`,
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(download.statusCode).toBe(200);
    expect(download.headers["content-type"]).toContain("application/pdf");
    expect(download.headers["content-disposition"]).toContain('filename="factura _a_o_.pdf"');
    expect(download.headers["content-disposition"]).toContain(
      "filename*=UTF-8''factura%20%22a%C3%B1o%22.pdf",
    );
    expect(download.headers["x-content-type-options"]).toBe("nosniff");
    expect(download.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
    expect(reads).toEqual([USER]);

    const missing = await seller.http.inject({
      method: "GET",
      url: `/documents/${SALE}/file`,
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(missing.statusCode).toBe(404);

    const broken = await seller.http.inject({
      method: "GET",
      url: `/documents/${BLOB}/file`,
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(broken.statusCode).toBe(500);
    expect(broken.json()).toEqual({ error: "No pudimos leer los comprobantes." });

    const badId = await seller.http.inject({
      method: "GET",
      url: "/documents/not-a-uuid/file",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(badId.statusCode).toBe(400);

    const empty = uploadBody({ file: Buffer.alloc(0) });
    const emptyFile = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...empty.headers, "idempotency-key": "doc-empty" },
      payload: empty.payload,
    });
    expect(emptyFile.statusCode).toBe(400);

    const changed = uploadBody({ documentId: SALE });
    const conflict = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...changed.headers, "idempotency-key": "doc-1" },
      payload: changed.payload,
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Esa clave ya se usó con otros datos." });

    const duplicate = uploadBody({ classification: "ticket" });
    const duplicateRow = await seller.http.inject({
      method: "POST",
      url: "/documents",
      headers: { ...headers, ...duplicate.headers, "idempotency-key": "doc-dup" },
      payload: duplicate.payload,
    });
    expect(duplicateRow.statusCode).toBe(409);
    expect(duplicateRow.json()).toEqual({ error: "Ya hay un registro con esos datos." });

    const anonymous = await seller.http.inject({ method: "GET", url: "/documents" });
    expect(anonymous.statusCode).toBe(401);
  });

  it("lets an admin create a sale and link it, and keeps a draft pending", async () => {
    const sales: SaleConfirmation[] = [];
    const proposals: SaleProposalSubmission[] = [];
    const links: DocumentLinking[] = [];
    const admin = await boot(
      "ADMIN",
      catalog({
        confirmSale: async (input) => {
          sales.push(input);
          return { replayed: false, commandId: COMMAND, result: confirmedSale(input.saleId) };
        },
        submitSaleProposal: async (input) => {
          proposals.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              proposalId: input.proposalId,
              status: "pending_review",
              currentVersion: 1,
              confirmedSaleId: null,
              createdByUserId: USER,
              customerPartyId: input.customerPartyId,
              sellerPartyId: input.sellerPartyId,
              description: input.description,
              saleDate: input.saleDate,
              dueDate: input.dueDate,
              expectedCashDate: input.expectedCashDate,
              currency: input.currency,
              netAmountMinor: input.netAmountMinor,
            },
          };
        },
        linkDocumentReview: async (input) => {
          links.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              reviewItemId: input.reviewItemId,
              documentId: DOCUMENT,
              status: "linked",
              subject: input.subject,
              financialMovementCreated: false,
            },
          };
        },
        listPendingDocumentReviews: async () => [
          {
            reviewItemId: REVIEW,
            documentId: DOCUMENT,
            source: "ai_proposal",
            classification: "invoice",
            originalFilename: "factura.pdf",
            sha256: "a".repeat(64),
            byteSize: "12",
            duplicateOfDocumentId: null,
            processingStatus: "processed",
            extraction: null,
          },
        ],
      }),
    );
    const headers = writeHeaders(admin);
    const queue = await admin.http.inject({
      method: "GET",
      url: "/documents/reviews",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` },
    });
    expect(queue.statusCode).toBe(200);
    expect(queue.json()).toMatchObject([{ source: "ai_proposal", reviewItemId: REVIEW }]);

    const created = await admin.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...headers, "idempotency-key": "move-sale" },
      payload: {
        kind: "sale",
        linkId: LINK,
        sale: saleBody(),
      },
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      linked: true,
      kind: "sale",
      subjectId: SALE,
      reviewItemId: REVIEW,
    });
    expect(sales[0]?.idempotencyKey).toBe("move-sale");
    expect(links[0]).toMatchObject({
      idempotencyKey: "move-sale",
      reviewItemId: REVIEW,
      subject: { type: "sale", id: SALE },
    });

    const { saleId: _ignoredSaleId, ...proposalDraft } = saleBody();
    const draft = await admin.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...headers, "idempotency-key": "move-draft" },
      payload: {
        kind: "sale_proposal",
        proposal: { ...proposalDraft, proposalId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" },
      },
    });
    expect(draft.statusCode).toBe(200);
    expect(draft.json()).toMatchObject({ linked: false, kind: "sale_proposal" });
    expect(proposals).toHaveLength(1);
    expect(links).toHaveLength(1);

    const broken = await boot(
      "ADMIN",
      catalog({
        confirmSale: async () => {
          throw new SaleError("only an active admin can confirm a sale");
        },
      }),
    );
    const failed = await broken.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...writeHeaders(broken), "idempotency-key": "move-fail" },
      payload: { kind: "sale", linkId: LINK, sale: saleBody() },
    });
    expect(failed.statusCode).toBe(422);
    expect(failed.json()).toEqual({ error: "No se pudo guardar." });
    expect(JSON.stringify(failed.json())).not.toMatch(/only an active admin/);
  });

  it("refuses a seller review and an operator sale, and lets an operator link or discard", async () => {
    const links: DocumentLinking[] = [];
    const sales: SaleConfirmation[] = [];
    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "GET",
      url: "/documents/reviews",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual(CATALOG_FORBIDDEN);

    const operator = await boot(
      "OPERATOR",
      catalog({
        confirmSale: async (input) => {
          sales.push(input);
          return { replayed: false, commandId: COMMAND, result: confirmedSale(input.saleId) };
        },
        linkDocumentReview: async (input) => {
          if (input.subject.id === CUSTOMER) {
            throw new DocumentIntakeError("review item is no longer pending");
          }
          links.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              reviewItemId: input.reviewItemId,
              documentId: DOCUMENT,
              status: "linked",
              subject: input.subject,
              financialMovementCreated: false,
            },
          };
        },
        discardDocumentReview: async (input) => ({
          replayed: false,
          commandId: COMMAND,
          result: {
            reviewItemId: input.reviewItemId,
            documentId: DOCUMENT,
            status: "discarded",
            bytesRetained: true,
          },
        }),
      }),
    );
    const headers = writeHeaders(operator);
    const sale = await operator.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...headers, "idempotency-key": "op-sale" },
      payload: { kind: "sale", linkId: LINK, sale: saleBody() },
    });
    expect(sale.statusCode).toBe(403);
    expect(sale.json()).toEqual({ error: "Solo un admin puede crear esa operación." });
    expect(sales).toHaveLength(0);

    const linked = await operator.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/link`,
      headers: { ...headers, "idempotency-key": "op-link" },
      payload: { linkId: LINK, subjectType: "expense", subjectId: SALE },
    });
    expect(linked.statusCode).toBe(200);
    expect(links[0]?.subject).toEqual({ type: "expense", id: SALE });

    const discarded = await operator.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/discard`,
      headers: { ...headers, "idempotency-key": "op-discard" },
      payload: {},
    });
    expect(discarded.statusCode).toBe(200);
    expect(discarded.json()).toMatchObject({
      review: { status: "discarded", bytesRetained: true },
    });

    const stale = await operator.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/link`,
      headers: { ...headers, "idempotency-key": "op-stale" },
      payload: { linkId: LINK, subjectType: "expense", subjectId: CUSTOMER },
    });
    expect(stale.statusCode).toBe(422);
    expect(JSON.stringify(stale.json())).not.toMatch(/no longer pending/);
  });

  it("lets an owner read the workspace and an admin create the other movements", async () => {
    const ownerListed: Array<string | null> = [];
    const owner = await boot(
      "OWNER",
      catalog({
        listDocuments: async (_workspaceId, actorUserId) => {
          ownerListed.push(actorUserId);
          return [];
        },
      }),
    );
    const ownerList = await owner.http.inject({
      method: "GET",
      url: "/documents",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${owner.session}` },
    });
    expect(ownerList.statusCode).toBe(200);
    expect(ownerList.json()).toEqual([]);
    expect(ownerListed).toEqual([null]);

    const linked: string[] = [];
    const admin = await boot(
      "ADMIN",
      catalog({
        confirmExpense: async (input) =>
          ({
            replayed: false,
            commandId: COMMAND,
            result: { expenseId: input.expenseId },
          }) as Awaited<ReturnType<CatalogRead["confirmExpense"]>>,
        recordCollection: async (input) =>
          ({
            replayed: false,
            commandId: COMMAND,
            result: { collectionId: input.collectionId },
          }) as Awaited<ReturnType<CatalogRead["recordCollection"]>>,
        recordPayment: async (input) =>
          ({
            replayed: false,
            commandId: COMMAND,
            result: { paymentId: input.paymentId },
          }) as Awaited<ReturnType<CatalogRead["recordPayment"]>>,
        linkDocumentReview: async (input) => {
          linked.push(input.subject.type);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              reviewItemId: input.reviewItemId,
              documentId: DOCUMENT,
              status: "linked",
              subject: input.subject,
              financialMovementCreated: false,
            },
          };
        },
      }),
    );
    const headers = writeHeaders(admin);
    const expense = await admin.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...headers, "idempotency-key": "move-expense" },
      payload: {
        kind: "expense",
        linkId: LINK,
        expense: {
          expenseId: SALE,
          supplierPartyId: CUSTOMER,
          description: "Repuesto",
          expenseDate: "2026-12-09",
          dueDate: "2026-12-20",
          expectedPaymentDate: "2026-12-20",
          currency: "ARS",
          invoiceKind: "C",
          totalAmountMinor: "100000",
        },
      },
    });
    const collection = await admin.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...headers, "idempotency-key": "move-collection" },
      payload: {
        kind: "collection",
        linkId: LINK,
        collection: {
          collectionId: SALE,
          customerPartyId: CUSTOMER,
          financialAccountId: BLOB,
          amountMinor: "100000",
          collectionDate: "2026-12-09",
          currency: "ARS",
          allocations: [],
        },
      },
    });
    const payment = await admin.http.inject({
      method: "POST",
      url: `/documents/reviews/${REVIEW}/movements`,
      headers: { ...headers, "idempotency-key": "move-payment" },
      payload: {
        kind: "payment",
        linkId: LINK,
        payment: {
          paymentId: SALE,
          supplierPartyId: CUSTOMER,
          financialAccountId: BLOB,
          amountMinor: "100000",
          paymentDate: "2026-12-09",
          currency: "ARS",
          allocations: [],
        },
      },
    });
    expect(expense.statusCode).toBe(200);
    expect(collection.statusCode).toBe(200);
    expect(payment.statusCode).toBe(200);
    expect(linked).toEqual(["expense", "collection", "payment"]);

    const badReview = await admin.http.inject({
      method: "POST",
      url: "/documents/reviews/not-a-uuid/discard",
      headers: { ...headers, "idempotency-key": "bad-review" },
      payload: {},
    });
    expect(badReview.statusCode).toBe(400);
  });

  it("requeues a failed extraction for an admin or an operator and refuses the other roles", async () => {
    const seen: string[] = [];
    const catalogRead = catalog({
      reprocessDocument: async (input) => {
        seen.push(input.actorId ?? "");
        if (input.documentId !== DOCUMENT) {
          throw new DocumentNotFoundError();
        }
        return {
          replayed: false,
          commandId: COMMAND,
          result: {
            documentId: input.documentId,
            processingStatus: "received" as const,
            financialMovementCreated: false as const,
          },
        };
      },
    });
    const admin = await boot("ADMIN", catalogRead);
    const headers = writeHeaders(admin);
    const requeued = await admin.http.inject({
      method: "POST",
      url: `/documents/${DOCUMENT}/reprocess`,
      headers: { ...headers, "idempotency-key": "reprocess-1" },
      payload: {},
    });
    expect(requeued.statusCode).toBe(200);
    expect(requeued.json()).toMatchObject({
      document: {
        documentId: DOCUMENT,
        processingStatus: "received",
        financialMovementCreated: false,
      },
    });
    const operator = await boot("OPERATOR", catalogRead);
    const again = await operator.http.inject({
      method: "POST",
      url: `/documents/${DOCUMENT}/reprocess`,
      headers: { ...writeHeaders(operator), "idempotency-key": "reprocess-2" },
      payload: {},
    });
    expect(again.statusCode).toBe(200);
    const seller = await boot("SELLER", catalogRead);
    const refused = await seller.http.inject({
      method: "POST",
      url: `/documents/${DOCUMENT}/reprocess`,
      headers: { ...writeHeaders(seller), "idempotency-key": "reprocess-3" },
      payload: {},
    });
    expect(refused.statusCode).toBe(403);
    expect(seen).toEqual([USER, USER]);
  });
});

function catalog(overrides: Partial<CatalogRead> = {}): CatalogRead {
  return {
    ...createEmptyCatalog(),
    resolveSeller: async (workspaceId, userId) =>
      workspaceId === WORKSPACE && userId === USER
        ? { outcome: "resolved", sellerId: SELLER }
        : { outcome: "absent" },
    ...overrides,
  };
}

function uploadBody(options?: {
  type?: string;
  file?: Buffer;
  documentId?: string;
  classification?: string;
}) {
  const boundary = "----cpydoc";
  const file = options?.file ?? PDF;
  const type = options?.type ?? "application/pdf";
  const fields = {
    documentId: options?.documentId ?? DOCUMENT,
    blobId: BLOB,
    classification: options?.classification ?? "invoice",
  };
  const chunks = Object.entries(fields).map(([name, value]) =>
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
    ),
  );
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="factura.pdf"\r\nContent-Type: ${type}\r\n\r\n`,
    ),
    file,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return {
    payload: Buffer.concat(chunks),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}

function saleBody() {
  return {
    saleId: SALE,
    customerPartyId: CUSTOMER,
    sellerPartyId: SELLER,
    description: "Mesada",
    saleDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: "100000",
  };
}

function confirmedSale(saleId: string) {
  return {
    saleId,
    customerPartyId: CUSTOMER,
    sellerPartyId: SELLER,
    description: "Mesada",
    saleDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: "100000",
    vatAmountMinor: "21000",
    totalAmountMinor: "121000",
    salesVatRate: "0.21" as const,
    commissionRateSnapshot: null,
    billingStatus: "pending_invoice" as const,
    invoiceType: null,
    invoicePointOfSale: null,
    invoiceNumber: null,
    invoiceCae: null,
    collectionState: "pending" as const,
    receivableId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
    receivableOpenAmountMinor: "121000",
    cashMoved: false as const,
    commissionGenerated: false as const,
    commissionAmountMinor: "0",
  };
}

function writeHeaders(session: { session: string; csrf: string }) {
  return {
    cookie: `${SESSION_COOKIE_NAME}=${session.session}; ${CSRF_COOKIE_NAME}=${session.csrf}`,
    [CSRF_HEADER]: session.csrf,
  };
}

async function boot(role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER", catalogRead: CatalogRead) {
  if (app !== undefined) {
    await app.close();
    app = undefined;
  }
  if (observability !== undefined) {
    await observability.shutdown();
    observability = undefined;
  }
  const access = createInMemoryPreTenantAccess();
  await access.insertWorkspace({ id: WORKSPACE, name: "Acme", workosOrganizationId: "org_1" });
  await access.insertUser({
    id: USER,
    workosUserId: "user_1",
    email: "ada@example.com",
    name: "Ada",
  });
  await access.insertMembership({
    userId: USER,
    workspaceId: WORKSPACE,
    role,
    status: "ACTIVE",
    authorizationVersion: 1,
  });
  const workos = new FakeWorkOSClient();
  workos.registerCode("good", {
    userId: "user_1",
    email: "ada@example.com",
    organizationId: "org_1",
    sessionId: "sid_documents_1",
  });
  observability = startObservability({
    serviceName: "cpy-api",
    environment: "test",
    mode: "disabled",
  });
  const config = parseRuntimeConfig({
    APP_ENV: "test",
    SERVICE_NAME: "cpy-api",
    HTTP_PORT: "0",
  });
  app = await createApiApp(config, observability, {
    preTenant: access,
    workosClient: workos,
    catalog: catalogRead,
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const http = app.getHttpAdapter().getInstance();
  const login = await http.inject({ method: "GET", url: "/auth/login" });
  const state = cookieValue(login.headers, OAUTH_STATE_COOKIE);
  const verifier = cookieValue(login.headers, PKCE_COOKIE);
  const callback = await http.inject({
    method: "GET",
    url: `/auth/callback?code=good&state=${encodeURIComponent(state)}`,
    headers: { cookie: `${OAUTH_STATE_COOKIE}=${state}; ${PKCE_COOKIE}=${verifier}` },
  });
  expect(callback.statusCode).toBe(302);
  return {
    http,
    session: cookieValue(callback.headers, SESSION_COOKIE_NAME),
    csrf: cookieValue(callback.headers, CSRF_COOKIE_NAME),
  };
}

function cookieValue(headers: Record<string, unknown>, name: string): string {
  const raw = headers["set-cookie"];
  const lines = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? [raw] : [];
  const line = lines.find((item) => item.startsWith(`${name}=`));
  const value = line?.split(";")[0]?.slice(name.length + 1);
  if (value === undefined || value === "") {
    throw new Error(`missing cookie ${name}`);
  }
  return value;
}
