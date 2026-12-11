import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  CollectionError,
  IdempotencyConflictError,
  SaleError,
  SaleLockedError,
  SaleProposalError,
  SaleTransitionError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type CollectionRecording,
  type ConfirmedSale,
  type InMemoryPreTenantAccess,
  type SaleConfirmation,
  type SaleInvoicing,
  type SaleProposal,
  type SaleProposalSubmission,
} from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { recordCollectionBodySchema } from "./sales.schema.js";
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
const SELLER = "44444444-4444-4444-8444-444444444444";
const OTHER_SELLER = "77777777-7777-4777-8777-777777777777";
const CUSTOMER = "55555555-5555-4555-8555-555555555555";
const SALE = "88888888-8888-4888-8888-888888888888";
const OTHER_SALE = "99999999-9999-4999-8999-999999999999";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const COMMAND = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RECEIVABLE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PROPOSAL = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("sales HTTP", () => {
  it("lists every collection for an admin and only the seller's collections for a seller", async () => {
    const seen: Array<string | null> = [];
    const row = {
      collectionId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      collectionDate: "2026-12-01",
      instrument: "cash" as const,
      customerPartyId: CUSTOMER,
      customerName: "Norte",
      financialAccountId: ACCOUNT,
      accountName: "Caja",
      amountMinor: "1000",
      withholdingAmountMinor: "0",
      withholdingKind: null,
      appliedAmountMinor: "1000",
      saleLabel: "Servicio",
    };
    const admin = await boot(
      "ADMIN",
      catalog({
        listCollections: async (_workspaceId, sellerPartyId) => {
          seen.push(sellerPartyId);
          return [row];
        },
      }),
    );
    const listed = await admin.http.inject({
      method: "GET",
      url: "/sales/collections",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toEqual([row]);

    const seller = await boot(
      "SELLER",
      catalog({
        listCollections: async (_workspaceId, sellerPartyId) => {
          seen.push(sellerPartyId);
          return [];
        },
      }),
    );
    const own = await seller.http.inject({
      method: "GET",
      url: "/sales/collections",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(own.statusCode).toBe(200);
    expect(seen).toEqual([null, SELLER]);
  });

  it("filters sales and collections by year and month", async () => {
    const salesRanges: Array<{ year: number | null; month: number | null } | undefined> = [];
    const collectionRanges: Array<{ year: number | null; month: number | null } | undefined> = [];
    const admin = await boot(
      "ADMIN",
      catalog({
        listConfirmedSales: async (_workspace, _actor, range) => {
          salesRanges.push(range);
          return [];
        },
        listCollections: async (_workspace, _seller, range) => {
          collectionRanges.push(range);
          return [];
        },
      }),
    );
    const headers = { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` };
    const year = await admin.http.inject({ method: "GET", url: "/sales?year=2026", headers });
    const month = await admin.http.inject({
      method: "GET",
      url: "/sales/collections?year=2026&month=12",
      headers,
    });
    const missingYear = await admin.http.inject({
      method: "GET",
      url: "/sales?month=3",
      headers,
    });
    expect(year.statusCode).toBe(200);
    expect(month.statusCode).toBe(200);
    expect(missingYear.statusCode).toBe(400);
    expect(salesRanges).toEqual([{ year: 2026, month: null }]);
    expect(collectionRanges).toEqual([{ year: 2026, month: 12 }]);
  });

  it("lets an admin edit or void a clean sale and rejects a locked one", async () => {
    const edited: string[] = [];
    const voided: string[] = [];
    const change = {
      sale: confirmedSale({ saleId: SALE }),
      before: snapshot("330000"),
      after: snapshot("100000"),
    };
    const admin = await boot(
      "ADMIN",
      catalog({
        correctConfirmedSale: async (input) => {
          edited.push(input.saleId);
          if (input.netAmountMinor === "1") {
            throw new SaleLockedError();
          }
          return { replayed: false, commandId: COMMAND, result: change };
        },
        voidConfirmedSale: async (input) => {
          voided.push(input.saleId);
          if (input.reason === "bloqueada") {
            throw new SaleLockedError();
          }
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              ...change,
              sale: {
                ...change.sale,
                collectionState: "voided" as const,
                receivableOpenAmountMinor: "0",
              },
              after: { ...change.after, status: "voided" as const, receivableOpenAmountMinor: "0" },
            },
          };
        },
      }),
    );
    const headers = writeHeaders(admin);
    const { saleId: _saleId, ...correction } = saleBody();
    const saved = await admin.http.inject({
      method: "PATCH",
      url: `/sales/${SALE}`,
      headers: { ...headers, "idempotency-key": "edit-1" },
      payload: correction,
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({
      sale: { saleId: SALE },
      before: { netAmountMinor: "330000" },
    });
    expect(edited).toEqual([SALE]);

    const locked = await admin.http.inject({
      method: "PATCH",
      url: `/sales/${SALE}`,
      headers: { ...headers, "idempotency-key": "edit-2" },
      payload: { ...correction, netAmountMinor: "1" },
    });
    expect(locked.statusCode).toBe(409);
    expect(locked.json()).toEqual({
      error: "La venta ya tiene cobros o cheques y no se puede modificar.",
    });

    const removed = await admin.http.inject({
      method: "POST",
      url: `/sales/${SALE}/void`,
      headers: { ...headers, "idempotency-key": "void-1" },
      payload: {},
    });
    expect(removed.statusCode).toBe(200);
    expect(removed.json()).toMatchObject({
      sale: { collectionState: "voided", receivableOpenAmountMinor: "0" },
    });
    expect(voided).toEqual([SALE]);

    const blocked = await admin.http.inject({
      method: "POST",
      url: `/sales/${SALE}/void`,
      headers: { ...headers, "idempotency-key": "void-2" },
      payload: { reason: "bloqueada" },
    });
    expect(blocked.statusCode).toBe(409);
  });

  it("refuses confirmed-sale edits and voids from an accountant or a seller", async () => {
    for (const role of ["ACCOUNTANT", "SELLER"] as const) {
      const session = await boot(role, catalog());
      const headers = writeHeaders(session);
      const { saleId: _saleId, ...correction } = saleBody();
      const edited = await session.http.inject({
        method: "PATCH",
        url: `/sales/${SALE}`,
        headers: { ...headers, "idempotency-key": "edit-denied" },
        payload: correction,
      });
      const voided = await session.http.inject({
        method: "POST",
        url: `/sales/${SALE}/void`,
        headers: { ...headers, "idempotency-key": "void-denied" },
        payload: {},
      });
      expect(edited.statusCode).toBe(403);
      expect(voided.statusCode).toBe(403);
      expect(edited.json()).toEqual(CATALOG_FORBIDDEN);
    }
  });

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

  it("confirms a sale once for the same idempotency key and hides it from a seller", async () => {
    const seen: SaleConfirmation[] = [];
    const admin = await boot("ADMIN", catalog({ confirmSale: recordSale(seen) }));
    const body = saleBody();
    const headers = writeHeaders(admin);

    const missingKey = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "" },
      payload: body,
    });
    expect(missingKey.statusCode).toBe(400);
    expect(missingKey.json()).toEqual({ error: "La clave de idempotencia no es válida." });

    const missingCsrf = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}`, "idempotency-key": "sale-1" },
      payload: body,
    });
    expect(missingCsrf.statusCode).toBe(403);
    expect(missingCsrf.json()).toEqual(CSRF_FORBIDDEN);

    const created = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-1" },
      payload: body,
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      sale: {
        netAmountMinor: "100000",
        vatAmountMinor: "21000",
        totalAmountMinor: "121000",
        cashMoved: false,
      },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      workspaceId: WORKSPACE,
      actorId: USER,
      idempotencyKey: "sale-1",
      sellerPartyId: SELLER,
    });

    const replayed = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-1" },
      payload: body,
    });
    expect(replayed.statusCode).toBe(200);
    expect(replayed.json()).toMatchObject({ replayed: true });
    expect(seen).toHaveLength(1);

    const conflict = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-1" },
      payload: { ...body, netAmountMinor: "200000" },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Esa clave ya se usó con otros datos." });
    expect(JSON.stringify(conflict.json())).not.toMatch(/fingerprint|idempotency key was/i);

    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...writeHeaders(seller), "idempotency-key": "sale-2" },
      payload: saleBody(),
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual(CATALOG_FORBIDDEN);
  });

  it("lists the pending balance and lets a seller collect only that seller's sale", async () => {
    const collected: CollectionRecording[] = [];
    const rows = [
      confirmedSale({ saleId: SALE, sellerPartyId: SELLER, description: "Mesada" }),
      confirmedSale({ saleId: OTHER_SALE, sellerPartyId: OTHER_SELLER, description: "Ajena" }),
    ];
    const seller = await boot(
      "SELLER",
      catalog({
        listConfirmedSales: async () => rows,
        recordCollection: recordPayment(collected),
      }),
    );
    const list = await seller.http.inject({
      method: "GET",
      url: "/sales",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      expect.objectContaining({
        saleId: SALE,
        description: "Mesada",
        receivableOpenAmountMinor: "121000",
        collectionState: "pending",
      }),
    ]);

    const own = await seller.http.inject({
      method: "POST",
      url: "/sales/collections",
      headers: { ...writeHeaders(seller), "idempotency-key": "collect-1" },
      payload: collectionBody(),
    });
    expect(own.statusCode).toBe(200);
    expect(own.json()).toMatchObject({
      replayed: false,
      collection: { cashMoved: true, accountKind: "cash", unallocatedAmountMinor: "0" },
    });
    expect(collected[0]).toMatchObject({
      workspaceId: WORKSPACE,
      actorId: USER,
      customerPartyId: CUSTOMER,
    });

    const other = await seller.http.inject({
      method: "POST",
      url: "/sales/collections",
      headers: { ...writeHeaders(seller), "idempotency-key": "collect-2" },
      payload: collectionBody(OTHER_SALE),
    });
    expect(other.statusCode).toBe(422);
    expect(other.json()).toEqual({ error: "No se pudo guardar." });
    expect(JSON.stringify(other.json())).not.toMatch(/seller can collect/);

    const owner = await boot("OWNER", catalog());
    const blocked = await owner.http.inject({
      method: "POST",
      url: "/sales/collections",
      headers: { ...writeHeaders(owner), "idempotency-key": "collect-3" },
      payload: collectionBody(),
    });
    expect(blocked.statusCode).toBe(403);
  });

  it("does not echo the command error when a canje is rejected", async () => {
    const admin = await boot(
      "ADMIN",
      catalog({
        recordCollection: async () => {
          throw new CollectionError("canje cancels a receivable and does not move cash");
        },
      }),
    );
    const response = await admin.http.inject({
      method: "POST",
      url: "/sales/collections",
      headers: { ...writeHeaders(admin), "idempotency-key": "canje-1" },
      payload: { ...collectionBody(), financialAccountId: CANJE },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({ error: "No se pudo guardar." });

    const broken = await boot(
      "ADMIN",
      catalog({
        confirmSale: async () => {
          throw new SaleError("only an active admin can confirm a sale");
        },
      }),
    );
    const sale = await broken.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...writeHeaders(broken), "idempotency-key": "sale-x" },
      payload: saleBody(),
    });
    expect(sale.statusCode).toBe(422);
    expect(sale.json()).toEqual({ error: "No se pudo guardar." });
    expect(JSON.stringify(sale.json())).not.toMatch(/admin/);
  });

  it("lets a seller submit a proposal and only an admin confirm the current version", async () => {
    const seen: SaleProposalSubmission[] = [];
    const pending = proposal();
    const seller = await boot(
      "SELLER",
      catalog({
        listPendingSaleProposals: async () => [pending],
        submitSaleProposal: async (input) => {
          const previous = seen.find((item) => item.idempotencyKey === input.idempotencyKey);
          if (previous !== undefined && previous.netAmountMinor !== input.netAmountMinor) {
            throw new IdempotencyConflictError();
          }
          if (previous === undefined) {
            seen.push(input);
          }
          return { replayed: previous !== undefined, commandId: COMMAND, result: pending };
        },
      }),
    );
    const headers = writeHeaders(seller);
    const created = await seller.http.inject({
      method: "POST",
      url: "/sales/proposals",
      headers: { ...headers, "idempotency-key": "proposal-1" },
      payload: proposalBody(),
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      proposal: { proposalId: PROPOSAL, status: "pending_review", confirmedSaleId: null },
    });
    expect(seen[0]).toMatchObject({ workspaceId: WORKSPACE, actorId: USER, sellerPartyId: SELLER });

    const replayed = await seller.http.inject({
      method: "POST",
      url: "/sales/proposals",
      headers: { ...headers, "idempotency-key": "proposal-1" },
      payload: proposalBody(),
    });
    expect(replayed.json()).toMatchObject({ replayed: true });

    const conflict = await seller.http.inject({
      method: "POST",
      url: "/sales/proposals",
      headers: { ...headers, "idempotency-key": "proposal-1" },
      payload: { ...proposalBody(), netAmountMinor: "200000" },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Esa clave ya se usó con otros datos." });

    const missing = await seller.http.inject({
      method: "POST",
      url: "/sales/proposals",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${seller.session}`,
        "idempotency-key": "proposal-2",
      },
      payload: proposalBody(),
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toEqual(CSRF_FORBIDDEN);

    const denied = await seller.http.inject({
      method: "POST",
      url: `/sales/proposals/${PROPOSAL}/confirm`,
      headers: { ...headers, "idempotency-key": "proposal-confirm" },
      payload: { expectedVersion: 1 },
    });
    expect(denied.statusCode).toBe(403);

    const admin = await boot(
      "ADMIN",
      catalog({
        listPendingSaleProposals: async () => [pending],
        confirmSaleProposal: async () => ({
          replayed: false,
          commandId: COMMAND,
          result: {
            proposal: { ...pending, status: "accepted", confirmedSaleId: SALE },
            sale: confirmedSale({ saleId: SALE }),
          },
        }),
        rejectSaleProposal: async () => {
          throw new SaleProposalError("only the current proposal version can change");
        },
      }),
    );
    const list = await admin.http.inject({
      method: "GET",
      url: "/sales/proposals",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      expect.objectContaining({
        proposalId: PROPOSAL,
        status: "pending_review",
        currentVersion: 1,
      }),
    ]);
    const confirmed = await admin.http.inject({
      method: "POST",
      url: `/sales/proposals/${PROPOSAL}/confirm`,
      headers: { ...writeHeaders(admin), "idempotency-key": "proposal-confirm" },
      payload: { expectedVersion: 1 },
    });
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.json()).toMatchObject({
      proposal: { status: "accepted", confirmedSaleId: SALE },
      sale: {
        vatAmountMinor: "21000",
        totalAmountMinor: "121000",
        billingStatus: "pending_invoice",
      },
    });
    const stale = await admin.http.inject({
      method: "POST",
      url: `/sales/proposals/${PROPOSAL}/reject`,
      headers: { ...writeHeaders(admin), "idempotency-key": "proposal-reject" },
      payload: { expectedVersion: 1 },
    });
    expect(stale.statusCode).toBe(422);
    expect(stale.json()).toEqual({ error: "No se pudo guardar." });
    expect(JSON.stringify(stale.json())).not.toMatch(/current proposal version/);
  });
});

function recordSale(seen: SaleConfirmation[]): CatalogRead["confirmSale"] {
  return async (input) => {
    const previous = seen.find((item) => item.idempotencyKey === input.idempotencyKey);
    if (previous !== undefined && previous.netAmountMinor !== input.netAmountMinor) {
      throw new IdempotencyConflictError();
    }
    if (previous === undefined) {
      seen.push(input);
    }
    return {
      replayed: previous !== undefined,
      commandId: COMMAND,
      result: confirmedSale({
        saleId: input.saleId,
        sellerPartyId: input.sellerPartyId,
        customerPartyId: input.customerPartyId,
        description: input.description,
        netAmountMinor: input.netAmountMinor,
      }),
    };
  };
}

function recordPayment(seen: CollectionRecording[]): CatalogRead["recordCollection"] {
  return async (input) => {
    if (input.allocations.some((allocation) => allocation.saleId === OTHER_SALE)) {
      throw new CollectionError("a seller can collect only that seller's sales");
    }
    seen.push(input);
    const allocated = input.allocations.reduce(
      (sum, allocation) => sum + BigInt(allocation.amountMinor),
      0n,
    );
    return {
      replayed: false,
      commandId: COMMAND,
      result: {
        collectionId: input.collectionId,
        customerPartyId: input.customerPartyId,
        financialAccountId: input.financialAccountId ?? null,
        accountKind: "cash" as const,
        instrument: "account" as const,
        currency: input.currency,
        amountMinor: input.amountMinor,
        withholdingAmountMinor: input.withholdingAmountMinor ?? "0",
        withholdingKind: input.withholdingKind ?? null,
        allocatedAmountMinor: allocated.toString(),
        unallocatedAmountMinor: (BigInt(input.amountMinor) - allocated).toString(),
        collectionDate: input.collectionDate,
        note: input.note ?? null,
        cashMoved: true,
        cashMovementId: COMMAND,
        checkId: null,
        commissionGenerated: false,
        allocations: input.allocations.map((allocation) => ({
          saleId: allocation.saleId,
          amountMinor: allocation.amountMinor,
          receivableOpenAmountMinor: "0",
          collectionState: "collected" as const,
        })),
      },
    };
  };
}

function snapshot(netAmountMinor: string) {
  const net = BigInt(netAmountMinor);
  const vat = (net * 21n + 50n) / 100n;
  return {
    customerPartyId: CUSTOMER,
    sellerPartyId: SELLER,
    description: "Mesada",
    saleDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedCashDate: "2026-12-20",
    netAmountMinor,
    vatAmountMinor: vat.toString(),
    totalAmountMinor: (net + vat).toString(),
    receivableOpenAmountMinor: (net + vat).toString(),
    commissionAmountMinor: "0",
    status: "confirmed" as const,
  };
}

function confirmedSale(overrides: Partial<ConfirmedSale> & { saleId: string }): ConfirmedSale {
  const net = BigInt(overrides.netAmountMinor ?? "100000");
  const vat = (net * 21n + 50n) / 100n;
  const total = net + vat;
  return {
    saleId: overrides.saleId,
    customerPartyId: overrides.customerPartyId ?? CUSTOMER,
    sellerPartyId: overrides.sellerPartyId ?? SELLER,
    description: overrides.description ?? "Mesada",
    saleDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: net.toString(),
    vatAmountMinor: vat.toString(),
    totalAmountMinor: total.toString(),
    salesVatRate: "0.21",
    commissionRateSnapshot: null,
    commissionAmountMinor: "0",
    billingStatus: "pending_invoice",
    invoiceType: null,
    invoicePointOfSale: null,
    invoiceNumber: null,
    invoiceCae: null,
    collectionState: "pending",
    receivableId: RECEIVABLE,
    receivableOpenAmountMinor: total.toString(),
    cashMoved: false,
    commissionGenerated: false,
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

function proposal(overrides: Partial<SaleProposal> = {}): SaleProposal {
  return {
    proposalId: PROPOSAL,
    status: "pending_review",
    currentVersion: 1,
    confirmedSaleId: null,
    createdByUserId: USER,
    customerPartyId: CUSTOMER,
    sellerPartyId: SELLER,
    description: "Mesada",
    saleDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedCashDate: "2026-12-20",
    currency: "ARS",
    netAmountMinor: "100000",
    ...overrides,
  };
}

function proposalBody() {
  return {
    proposalId: PROPOSAL,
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

describe("sales billing axis HTTP", () => {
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

  it("creates a sale with its billing status and waits for an invoice by default", async () => {
    const seen: SaleConfirmation[] = [];
    const admin = await boot(
      "ADMIN",
      catalog({
        confirmSale: async (input) => {
          seen.push(input);
          const net = BigInt(input.netAmountMinor);
          const noInvoice = input.billingStatus === "no_invoice";
          const vat = noInvoice ? 0n : (net * 21n + 50n) / 100n;
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              ...confirmedSale({ saleId: input.saleId, netAmountMinor: input.netAmountMinor }),
              vatAmountMinor: vat.toString(),
              totalAmountMinor: (net + vat).toString(),
              receivableOpenAmountMinor: (net + vat).toString(),
              billingStatus: input.billingStatus ?? "pending_invoice",
            },
          };
        },
      }),
    );
    const headers = writeHeaders(admin);
    const noInvoice = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-no-invoice" },
      payload: { ...saleBody(), billingStatus: "no_invoice" },
    });
    expect(noInvoice.statusCode).toBe(200);
    expect(noInvoice.json()).toMatchObject({
      sale: { billingStatus: "no_invoice", vatAmountMinor: "0", totalAmountMinor: "100000" },
    });
    const byDefault = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-default" },
      payload: saleBody(),
    });
    expect(byDefault.json()).toMatchObject({ sale: { billingStatus: "pending_invoice" } });
    expect(seen.map((input) => input.billingStatus)).toEqual(["no_invoice", "pending_invoice"]);
  });

  it("forwards an invoice reference only with an invoiced sale and rejects a malformed CAE", async () => {
    const seen: SaleConfirmation[] = [];
    const admin = await boot("ADMIN", catalog({ confirmSale: recordSale(seen) }));
    const headers = writeHeaders(admin);
    const badCae = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-bad-cae" },
      payload: {
        ...saleBody(),
        billingStatus: "invoiced",
        invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234, cae: "123" },
      },
    });
    expect(badCae.statusCode).toBe(400);
    const valid = await admin.http.inject({
      method: "POST",
      url: "/sales",
      headers: { ...headers, "idempotency-key": "sale-invoiced" },
      payload: {
        ...saleBody(),
        billingStatus: "invoiced",
        invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234 },
      },
    });
    expect(valid.statusCode).toBe(200);
    expect(seen[0]).toMatchObject({
      billingStatus: "invoiced",
      invoice: { invoiceType: "A", pointOfSale: 3, invoiceNumber: 1234 },
    });
  });

  it("filters the list by billing status and by collection status", async () => {
    const admin = await boot(
      "ADMIN",
      catalog({
        listConfirmedSales: async () => [
          confirmedSale({ saleId: SALE }),
          {
            ...confirmedSale({ saleId: OTHER_SALE }),
            billingStatus: "no_invoice",
            vatAmountMinor: "0",
            totalAmountMinor: "100000",
            collectionState: "collected",
            receivableOpenAmountMinor: "0",
          },
        ],
      }),
    );
    const headers = { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` };
    const informal = await admin.http.inject({
      method: "GET",
      url: "/sales?billingStatus=no_invoice",
      headers,
    });
    expect(informal.json().map((sale: { saleId: string }) => sale.saleId)).toEqual([OTHER_SALE]);
    const pending = await admin.http.inject({
      method: "GET",
      url: "/sales?collectionStatus=pending&year=2026",
      headers,
    });
    expect(pending.json().map((sale: { saleId: string }) => sale.saleId)).toEqual([SALE]);
    const unknown = await admin.http.inject({
      method: "GET",
      url: "/sales?billingStatus=paid",
      headers,
    });
    expect(unknown.statusCode).toBe(400);
  });

  it("registers an invoice for an admin or operator, refuses others, and maps a transition to 409", async () => {
    const seen: SaleInvoicing[] = [];
    const operator = await boot(
      "OPERATOR",
      catalog({
        invoiceConfirmedSale: async (input) => {
          seen.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              ...confirmedSale({ saleId: input.saleId }),
              billingStatus: "invoiced",
              invoiceType: input.invoice.invoiceType,
              invoicePointOfSale: input.invoice.pointOfSale,
              invoiceNumber: input.invoice.invoiceNumber,
              invoiceCae: input.invoice.cae ?? null,
            },
          };
        },
      }),
    );
    const headers = writeHeaders(operator);
    const invoice = {
      invoiceType: "A",
      pointOfSale: 3,
      invoiceNumber: 1234,
      cae: "12345678901234",
    };
    const saved = await operator.http.inject({
      method: "POST",
      url: `/sales/${SALE}/invoice`,
      headers: { ...headers, "idempotency-key": "invoice-1" },
      payload: invoice,
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({
      sale: {
        billingStatus: "invoiced",
        invoiceType: "A",
        invoicePointOfSale: 3,
        invoiceNumber: 1234,
        invoiceCae: "12345678901234",
        collectionState: "pending",
      },
    });
    expect(seen[0]).toMatchObject({ saleId: SALE, invoice });

    const badPos = await operator.http.inject({
      method: "POST",
      url: `/sales/${SALE}/invoice`,
      headers: { ...headers, "idempotency-key": "invoice-2" },
      payload: { ...invoice, pointOfSale: 0 },
    });
    expect(badPos.statusCode).toBe(400);

    const notUuid = await operator.http.inject({
      method: "POST",
      url: "/sales/not-a-sale/invoice",
      headers: { ...headers, "idempotency-key": "invoice-3" },
      payload: invoice,
    });
    expect(notUuid.statusCode).toBe(400);

    const noCsrf = await operator.http.inject({
      method: "POST",
      url: `/sales/${SALE}/invoice`,
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${operator.session}`,
        "idempotency-key": "invoice-5",
      },
      payload: invoice,
    });
    expect(noCsrf.statusCode).toBe(403);

    // boot() closes the previous app, so each role is booted only when it is used.
    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: `/sales/${SALE}/invoice`,
      headers: { ...writeHeaders(seller), "idempotency-key": "invoice-4" },
      payload: invoice,
    });
    expect(denied.statusCode).toBe(403);

    const transition = await boot(
      "ADMIN",
      catalog({
        invoiceConfirmedSale: async () => {
          throw new SaleTransitionError("La venta ya está facturada.");
        },
      }),
    );
    const conflict = await transition.http.inject({
      method: "POST",
      url: `/sales/${SALE}/invoice`,
      headers: { ...writeHeaders(transition), "idempotency-key": "invoice-6" },
      payload: invoice,
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "La venta ya está facturada." });
  });
});

describe("collection body", () => {
  it("requires a kind only when there is a withholding, and an account only without a check", () => {
    const check = { checkNumber: "5544", issuerBank: "Nación", dueDate: "2026-12-20" };
    expect(
      recordCollectionBodySchema.safeParse({
        ...collectionBody(),
        withholdingAmountMinor: "0",
        withholdingKind: "iibb",
      }).success,
    ).toBe(false);
    expect(
      recordCollectionBodySchema.safeParse({
        ...collectionBody(),
        withholdingAmountMinor: "21000",
      }).success,
    ).toBe(false);
    const { financialAccountId: _account, ...withoutAccount } = collectionBody();
    expect(recordCollectionBodySchema.safeParse(withoutAccount).success).toBe(false);
    expect(recordCollectionBodySchema.safeParse({ ...collectionBody(), check }).success).toBe(
      false,
    );
    expect(
      recordCollectionBodySchema.safeParse({
        ...withoutAccount,
        check,
        withholdingAmountMinor: "21000",
        withholdingKind: "iva",
      }).success,
    ).toBe(true);
  });
});

function collectionBody(saleId = SALE) {
  return {
    collectionId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    customerPartyId: CUSTOMER,
    financialAccountId: ACCOUNT,
    amountMinor: "121000",
    collectionDate: "2026-12-09",
    currency: "ARS",
    allocations: [{ saleId, amountMinor: "121000" }],
  };
}

function catalog(overrides: Partial<CatalogRead> = {}): CatalogRead {
  return {
    listCustomers: async () => [],
    listSellers: async () => [],
    listSuppliers: async () => [],
    listPartners: async () => [],
    readCompanyProfile: async () => null,
    updateCompanyProfile: async () => {
      throw new Error("not used");
    },
    listAccounts: async () => [],
    listBalances: async () => [],
    readConsolidatedCash: async () => "0",
    resolveSeller: async (workspaceId, userId) =>
      workspaceId === WORKSPACE && userId === USER
        ? { outcome: "resolved", sellerId: SELLER }
        : { outcome: "absent" },
    registerParty: async () => {
      throw new Error("not used");
    },
    openFinancialAccount: async () => {
      throw new Error("not used");
    },
    listConfirmedSales: async () => [],
    confirmSale: async () => {
      throw new Error("not used");
    },
    correctConfirmedSale: async () => {
      throw new Error("not used");
    },
    voidConfirmedSale: async () => {
      throw new Error("not used");
    },
    recordCollection: async () => {
      throw new Error("not used");
    },
    listCollections: async () => [],
    listExpensePayments: async () => [],
    listCommissionPayments: async () => [],
    listCashbook: async () => [],
    listReceivedChecks: async () => [],
    depositReceivedCheck: async () => {
      throw new Error("not used");
    },
    clearReceivedCheck: async () => {
      throw new Error("not used");
    },
    bounceReceivedCheck: async () => {
      throw new Error("not used");
    },
    listPendingSaleProposals: async () => [],
    submitSaleProposal: async () => {
      throw new Error("not used");
    },
    correctSaleProposal: async () => {
      throw new Error("not used");
    },
    confirmSaleProposal: async () => {
      throw new Error("not used");
    },
    rejectSaleProposal: async () => {
      throw new Error("not used");
    },
    listConfirmedExpenses: async () => [],
    confirmExpense: async () => {
      throw new Error("not used");
    },
    recordPayment: async () => {
      throw new Error("not used");
    },
    listOpeningBalances: async () => [],
    listPartnerWithdrawals: async () => [],
    listAccountTransfers: async () => [],
    recordOpeningBalance: async () => {
      throw new Error("not used");
    },
    recordPartnerWithdrawal: async () => {
      throw new Error("not used");
    },
    recordAccountTransfer: async () => {
      throw new Error("not used");
    },
    listSellerCommissionRates: async () => [],
    setSellerCommissionRate: async () => {
      throw new Error("not used");
    },
    listSaleCommissions: async () => [],
    recordCommissionPayment: async () => {
      throw new Error("not used");
    },
    listDocuments: async () => [],
    readDocumentFile: async () => {
      throw new Error("not used");
    },
    receiveDocument: async () => {
      throw new Error("not used");
    },
    listPendingDocumentReviews: async () => [],
    claimDocumentExtraction: async () => null,
    saveDocumentExtraction: async () => {
      throw new Error("not used");
    },
    readTelegramLinkStatus: async () => ({ linked: false, externalUsername: null, linkedAt: null }),
    issueTelegramLinkCode: async () => {
      throw new Error("catalog writes are unavailable");
    },
    revokeTelegramLink: async () => {},
    messagingUpdateOutcome: async () => null,
    rememberMessagingUpdate: async (input) => input.outcome,
    consumeTelegramLinkCode: async () => "link_rejected" as const,
    resolveTelegramSender: async () => null,
    reprocessDocument: async () => {
      throw new Error("not used");
    },
    linkDocumentReview: async () => {
      throw new Error("not used");
    },
    discardDocumentReview: async () => {
      throw new Error("not used");
    },
    readOperationalDashboard: async () => {
      throw new Error("not used");
    },
    close: async () => {},
    ...overrides,
  };
}

function writeHeaders(session: { session: string; csrf: string }) {
  return {
    cookie: `${SESSION_COOKIE_NAME}=${session.session}; ${CSRF_COOKIE_NAME}=${session.csrf}`,
    [CSRF_HEADER]: session.csrf,
  };
}

async function boot(
  role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT",
  catalogRead: CatalogRead,
) {
  if (app !== undefined) {
    await app.close();
    app = undefined;
  }
  if (observability !== undefined) {
    await observability.shutdown();
    observability = undefined;
  }
  const access = createInMemoryPreTenantAccess();
  await seed(access, role);
  const workos = new FakeWorkOSClient();
  workos.registerCode("good", {
    userId: "user_1",
    email: "ada@example.com",
    organizationId: "org_1",
    sessionId: "sid_sales_1",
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

async function seed(
  access: InMemoryPreTenantAccess,
  role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT",
) {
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
}

function cookieValue(headers: Record<string, unknown>, name: string): string {
  const raw = headers["set-cookie"];
  const lines = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? [raw] : [];
  const line = lines.find((item) => item.startsWith(`${name}=`));
  return line === undefined ? "" : (line.split(";")[0] ?? "").slice(name.length + 1);
}
