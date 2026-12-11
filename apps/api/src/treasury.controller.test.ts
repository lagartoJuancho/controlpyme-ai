import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  IdempotencyConflictError,
  PartnerReimbursementError,
  TreasuryPositionError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type InMemoryPreTenantAccess,
  type OpeningBalanceRecording,
  type PartnerReimbursementRecording,
} from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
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
const ACCOUNT = "66666666-6666-4666-8666-666666666666";
const OTHER = "77777777-7777-4777-8777-777777777777";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PARTNER = "55555555-5555-4555-8555-555555555555";
const OPENING = "88888888-8888-4888-8888-888888888888";
const WITHDRAWAL = "99999999-9999-4999-8999-999999999999";
const TRANSFER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const COMMAND = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MOVEMENT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const MOVEMENT_IN = "ffffffff-ffff-4fff-8fff-ffffffffffff";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("treasury HTTP", () => {
  it("does not give a seller the cash book", async () => {
    const seller = await boot("SELLER", catalog());
    const response = await seller.http.inject({
      method: "GET",
      url: "/treasury/movements",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(response.statusCode).toBe(403);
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

  it("stores the opening date an operator submits and refuses the other roles", async () => {
    const seen: OpeningBalanceRecording[] = [];
    const operator = await boot("OPERATOR", catalog({ recordOpeningBalance: recordOpening(seen) }));
    const headers = writeHeaders(operator);
    const body = openingBody();
    const created = await operator.http.inject({
      method: "POST",
      url: "/treasury/openings",
      headers: { ...headers, "idempotency-key": "open-1" },
      payload: body,
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      opening: {
        balanceDate: "2026-11-15",
        amountMinor: "100000",
        countedAsPeriodIncome: false,
        provenance: "arqueo de noviembre",
      },
    });
    expect(seen[0]).toMatchObject({
      workspaceId: WORKSPACE,
      actorId: USER,
      balanceDate: "2026-11-15",
    });

    const replayed = await operator.http.inject({
      method: "POST",
      url: "/treasury/openings",
      headers: { ...headers, "idempotency-key": "open-1" },
      payload: body,
    });
    expect(replayed.json()).toMatchObject({ replayed: true });
    expect(seen).toHaveLength(1);

    const conflict = await operator.http.inject({
      method: "POST",
      url: "/treasury/openings",
      headers: { ...headers, "idempotency-key": "open-1" },
      payload: { ...body, amountMinor: "1" },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Esa clave ya se usó con otros datos." });
    expect(JSON.stringify(conflict.json())).not.toMatch(/fingerprint|idempotency key was/i);

    const missing = await operator.http.inject({
      method: "POST",
      url: "/treasury/openings",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${operator.session}`,
        "idempotency-key": "open-2",
      },
      payload: body,
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toEqual(CSRF_FORBIDDEN);

    for (const role of ["SELLER", "OWNER"] as const) {
      const reader = await boot(role, catalog());
      const denied = await reader.http.inject({
        method: "POST",
        url: "/treasury/openings",
        headers: { ...writeHeaders(reader), "idempotency-key": `open-${role}` },
        payload: body,
      });
      expect(denied.statusCode).toBe(403);
      expect(denied.json()).toEqual(CATALOG_FORBIDDEN);
    }
  });

  it("lets an operator withdraw and transfer, and lets a seller read", async () => {
    const seller = await boot(
      "SELLER",
      catalog({
        listOpeningBalances: async () => [
          {
            openingBalanceId: OPENING,
            financialAccountId: ACCOUNT,
            amountMinor: "100000",
            currency: "ARS",
            balanceDate: "2026-11-15",
            provenance: "arqueo de noviembre",
            countedAsPeriodIncome: false,
          },
        ],
        listPartners: async () => [
          { partyId: PARTNER, displayName: "Socio Norte", taxId: null, status: "active" },
        ],
      }),
    );
    const list = await seller.http.inject({
      method: "GET",
      url: "/treasury/openings",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      expect.objectContaining({ balanceDate: "2026-11-15", countedAsPeriodIncome: false }),
    ]);
    const partners = await seller.http.inject({
      method: "GET",
      url: "/treasury/partners",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(partners.statusCode).toBe(200);
    expect(partners.json()).toEqual([
      expect.objectContaining({ partyId: PARTNER, displayName: "Socio Norte" }),
    ]);

    const admin = await boot(
      "ADMIN",
      catalog({
        recordPartnerWithdrawal: async (input) => {
          if (input.financialAccountId === CANJE) {
            throw new TreasuryPositionError("a partner withdrawal uses a bank or cash account");
          }
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              ...input,
              reference: input.reference ?? null,
              blueRateArsPerUsd: input.blueRateArsPerUsd ?? null,
              usdAmountMinor: input.blueRateArsPerUsd === undefined ? null : "1000",
              cashMovementId: MOVEMENT,
              cashMoved: true as const,
              expenseGenerated: false as const,
              payableCreated: false as const,
            },
          };
        },
        recordAccountTransfer: async (input) => ({
          replayed: false,
          commandId: COMMAND,
          result: {
            ...input,
            reference: input.reference ?? null,
            sourceMovementId: MOVEMENT,
            destinationMovementId: MOVEMENT_IN,
            consolidatedUnchanged: true,
            expenseGenerated: false as const,
          },
        }),
      }),
    );
    const withdrawn = await admin.http.inject({
      method: "POST",
      url: "/treasury/withdrawals",
      headers: { ...writeHeaders(admin), "idempotency-key": "take-1" },
      payload: withdrawalBody(),
    });
    expect(withdrawn.statusCode).toBe(200);
    expect(withdrawn.json()).toMatchObject({
      withdrawal: { expenseGenerated: false, payableCreated: false, cashMoved: true },
    });

    const canje = await admin.http.inject({
      method: "POST",
      url: "/treasury/withdrawals",
      headers: { ...writeHeaders(admin), "idempotency-key": "take-canje" },
      payload: { ...withdrawalBody(), financialAccountId: CANJE },
    });
    expect(canje.statusCode).toBe(422);
    expect(canje.json()).toEqual({ error: "No se pudo guardar." });
    expect(JSON.stringify(canje.json())).not.toMatch(/canje|bank or cash/i);

    const moved = await admin.http.inject({
      method: "POST",
      url: "/treasury/transfers",
      headers: { ...writeHeaders(admin), "idempotency-key": "move-1" },
      payload: transferBody(),
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toMatchObject({
      transfer: { expenseGenerated: false, sourceAccountId: ACCOUNT, destinationAccountId: OTHER },
    });

    const same = await admin.http.inject({
      method: "POST",
      url: "/treasury/transfers",
      headers: { ...writeHeaders(admin), "idempotency-key": "move-same" },
      payload: { ...transferBody(), destinationAccountId: ACCOUNT },
    });
    expect(same.statusCode).toBe(400);
    expect(same.json()).toEqual({ error: "Revisá los datos." });

    const quoted = await admin.http.inject({
      method: "POST",
      url: "/treasury/withdrawals",
      headers: { ...writeHeaders(admin), "idempotency-key": "take-usd" },
      payload: { ...withdrawalBody(), amountMinor: "1450000", blueRateArsPerUsd: "1450" },
    });
    expect(quoted.statusCode).toBe(200);
    expect(quoted.json()).toMatchObject({
      withdrawal: { blueRateArsPerUsd: "1450", usdAmountMinor: "1000", amountMinor: "1450000" },
    });
    const rejected = await admin.http.inject({
      method: "POST",
      url: "/treasury/withdrawals",
      headers: { ...writeHeaders(admin), "idempotency-key": "take-bad-rate" },
      payload: { ...withdrawalBody(), blueRateArsPerUsd: "0" },
    });
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json()).toEqual({ error: "Revisá los datos." });
  });

  it("hides a duplicate opening and an unexpected failure", async () => {
    const duplicate = await boot(
      "OPERATOR",
      catalog({
        recordOpeningBalance: async () => {
          throw Object.assign(new Error("duplicate"), { code: "23505" });
        },
      }),
    );
    const duplicated = await duplicate.http.inject({
      method: "POST",
      url: "/treasury/openings",
      headers: { ...writeHeaders(duplicate), "idempotency-key": " open-dup " },
      payload: openingBody(),
    });
    expect(duplicated.statusCode).toBe(409);
    expect(duplicated.json()).toEqual({ error: "Ya hay un registro con esos datos." });

    const broken = await boot(
      "ADMIN",
      catalog({
        listOpeningBalances: async () => {
          throw new Error("select failed");
        },
        recordPartnerWithdrawal: async () => {
          throw new Error("insert failed");
        },
      }),
    );
    const unread = await broken.http.inject({
      method: "GET",
      url: "/treasury/openings",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${broken.session}` },
    });
    expect(unread.statusCode).toBe(500);
    expect(unread.json()).toEqual({ error: "No pudimos leer la caja." });
    expect(JSON.stringify(unread.json())).not.toMatch(/select failed/);
    const failed = await broken.http.inject({
      method: "POST",
      url: "/treasury/withdrawals",
      headers: { ...writeHeaders(broken), "idempotency-key": ["take-fail"] },
      payload: withdrawalBody(),
    });
    expect(failed.statusCode).toBe(500);
    expect(failed.json()).toEqual({ error: "No pudimos guardar la operación." });
    expect(JSON.stringify(failed.json())).not.toMatch(/insert failed/);
  });
});

describe("partner reimbursement HTTP", () => {
  it("records a reimbursement for an operator and replays the same key", async () => {
    const seen: PartnerReimbursementRecording[] = [];
    const operator = await boot(
      "OPERATOR",
      catalog({
        recordPartnerReimbursement: async (input) => {
          seen.push(input);
          return {
            replayed:
              seen.filter((item) => item.idempotencyKey === input.idempotencyKey).length > 1,
            commandId: COMMAND,
            result: {
              reimbursementId: input.reimbursementId,
              partnerPartyId: input.partnerPartyId,
              financialAccountId: input.financialAccountId,
              amountMinor: input.amountMinor,
              currency: "ARS",
              reimbursedOn: input.reimbursedOn,
              note: input.note ?? null,
              outstandingAfterMinor: "28400",
              cashMovementId: MOVEMENT,
              cashMoved: true,
              expenseGenerated: false,
              payableCreated: false,
            },
          };
        },
      }),
    );
    const headers = { ...writeHeaders(operator), "idempotency-key": "reimburse-1" };
    const body = reimbursementBody();
    const created = await operator.http.inject({
      method: "POST",
      url: "/treasury/reimbursements",
      headers,
      payload: body,
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      reimbursement: {
        amountMinor: "20000",
        currency: "ARS",
        outstandingAfterMinor: "28400",
        cashMoved: true,
        expenseGenerated: false,
        payableCreated: false,
      },
    });
    expect(seen[0]).toMatchObject({ amountMinor: "20000", note: "reembolso de la prensa" });

    const replay = await operator.http.inject({
      method: "POST",
      url: "/treasury/reimbursements",
      headers,
      payload: body,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toMatchObject({ replayed: true });
  });

  it("returns the domain message when a reimbursement exceeds the debt", async () => {
    const operator = await boot(
      "OPERATOR",
      catalog({
        recordPartnerReimbursement: async () => {
          throw new PartnerReimbursementError(
            "El reembolso supera el saldo pendiente con el socio ($ 484,00).",
          );
        },
      }),
    );
    const response = await operator.http.inject({
      method: "POST",
      url: "/treasury/reimbursements",
      headers: { ...writeHeaders(operator), "idempotency-key": "reimburse-big" },
      payload: { ...reimbursementBody(), amountMinor: "48401" },
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      error: "El reembolso supera el saldo pendiente con el socio ($ 484,00).",
    });
  });

  it("refuses a foreign currency and a seller who tries to reimburse", async () => {
    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: "/treasury/reimbursements",
      headers: { ...writeHeaders(seller), "idempotency-key": "reimburse-seller" },
      payload: reimbursementBody(),
    });
    expect(denied.statusCode).toBe(403);

    const operator = await boot("OPERATOR", catalog());
    const invalid = await operator.http.inject({
      method: "POST",
      url: "/treasury/reimbursements",
      headers: { ...writeHeaders(operator), "idempotency-key": "reimburse-usd" },
      payload: { ...reimbursementBody(), currency: "USD" },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("shows the debt per partner and the reimbursement history to a seller", async () => {
    const seller = await boot(
      "SELLER",
      catalog({
        readPartnerDebts: async () => ({
          partners: [
            {
              partnerPartyId: PARTNER,
              partnerName: "Socio Norte",
              advancedMinor: "48400",
              reimbursedMinor: "20000",
              outstandingMinor: "28400",
            },
          ],
          totalOutstandingMinor: "28400",
        }),
        listPartnerReimbursements: async () => [
          {
            reimbursementId: WITHDRAWAL,
            partnerPartyId: PARTNER,
            partnerName: "Socio Norte",
            financialAccountId: ACCOUNT,
            accountName: "Efectivo",
            amountMinor: "20000",
            currency: "ARS",
            reimbursedOn: "2026-12-10",
            note: null,
          },
        ],
      }),
    );
    const debts = await seller.http.inject({
      method: "GET",
      url: "/treasury/partner-debts",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(debts.statusCode).toBe(200);
    expect(debts.json()).toMatchObject({ totalOutstandingMinor: "28400" });
    const list = await seller.http.inject({
      method: "GET",
      url: "/treasury/reimbursements",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      expect.objectContaining({ amountMinor: "20000", partnerName: "Socio Norte" }),
    ]);
  });
});

function recordOpening(seen: OpeningBalanceRecording[]): CatalogRead["recordOpeningBalance"] {
  return async (input) => {
    const previous = seen.find((item) => item.idempotencyKey === input.idempotencyKey);
    if (previous !== undefined && previous.amountMinor !== input.amountMinor) {
      throw new IdempotencyConflictError();
    }
    if (previous === undefined) {
      seen.push(input);
    }
    return {
      replayed: previous !== undefined,
      commandId: COMMAND,
      result: {
        openingBalanceId: input.openingBalanceId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        currency: input.currency,
        balanceDate: input.balanceDate,
        provenance: input.provenance,
        cashMovementId: MOVEMENT,
        countedAsPeriodIncome: false,
      },
    };
  };
}

function openingBody() {
  return {
    openingBalanceId: OPENING,
    financialAccountId: ACCOUNT,
    amountMinor: "100000",
    balanceDate: "2026-11-15",
    currency: "ARS",
    provenance: "arqueo de noviembre",
  };
}

function reimbursementBody() {
  return {
    reimbursementId: WITHDRAWAL,
    partnerPartyId: PARTNER,
    financialAccountId: ACCOUNT,
    amountMinor: "20000",
    reimbursedOn: "2026-12-10",
    currency: "ARS",
    note: "reembolso de la prensa",
  };
}

function withdrawalBody() {
  return {
    withdrawalId: WITHDRAWAL,
    partnerPartyId: PARTNER,
    financialAccountId: ACCOUNT,
    amountMinor: "15000",
    withdrawalDate: "2026-12-09",
    currency: "ARS",
  };
}

function transferBody() {
  return {
    transferId: TRANSFER,
    sourceAccountId: ACCOUNT,
    destinationAccountId: OTHER,
    amountMinor: "20000",
    transferDate: "2026-12-09",
    currency: "ARS",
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
        ? { outcome: "resolved", sellerId: "44444444-4444-4444-8444-444444444444" }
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
    listPartnerReimbursements: async () => [],
    readPartnerDebts: async () => ({ partners: [], totalOutstandingMinor: "0" }),
    listAccountTransfers: async () => [],
    recordOpeningBalance: async () => {
      throw new Error("not used");
    },
    recordPartnerWithdrawal: async () => {
      throw new Error("not used");
    },
    recordPartnerReimbursement: async () => {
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
  await seed(access, role);
  const workos = new FakeWorkOSClient();
  workos.registerCode("good", {
    userId: "user_1",
    email: "ada@example.com",
    organizationId: "org_1",
    sessionId: "sid_treasury_1",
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
  role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER",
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
