import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import {
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type InMemoryPreTenantAccess,
} from "@controlpyme/persistence";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import {
  CommandInputError,
  IdempotencyConflictError,
  type PartyRegistration,
} from "@controlpyme/persistence";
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
const OTHER = "33333333-3333-4333-8333-333333333333";
const SELLER = "44444444-4444-4444-8444-444444444444";
const PARTY = "55555555-5555-4555-8555-555555555555";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";

const customer = {
  partyId: PARTY,
  displayName: "Ana",
  taxId: null,
  status: "active" as const,
};

const account = {
  accountId: ACCOUNT,
  name: "Caja",
  kind: "cash" as const,
  currency: "ARS",
  includedInCash: true,
  movesCash: true,
  status: "active" as const,
};

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("catalog HTTP", () => {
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

  it("requires a session and reads only the actor workspace", async () => {
    const seen: string[] = [];
    const { http, session } = await boot("ADMIN", tracking(seen));
    const anonymous = await http.inject({ method: "GET", url: "/catalog/customers" });
    expect(anonymous.statusCode).toBe(401);

    const conflict = await http.inject({
      method: "GET",
      url: "/catalog/customers",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}`, "x-workspace-id": OTHER },
    });
    expect(conflict.statusCode).toBe(403);
    expect(seen).toEqual([]);

    const customers = await http.inject({
      method: "GET",
      url: "/catalog/customers",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(customers.statusCode).toBe(200);
    expect(customers.json()).toEqual([customer]);
    expect(seen).toEqual([WORKSPACE]);

    const cash = await http.inject({
      method: "GET",
      url: "/catalog/cash",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(cash.statusCode).toBe(200);
    expect(cash.json()).toEqual({ balanceMinor: "100000" });
  });

  it("lets an operator and an owner read cash, and hides it from a seller", async () => {
    const operator = await boot("OPERATOR");
    const operatorCash = await operator.http.inject({
      method: "GET",
      url: "/catalog/balances",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${operator.session}` },
    });
    expect(operatorCash.statusCode).toBe(200);
    expect(operatorCash.json()).toEqual([{ accountId: ACCOUNT, balanceMinor: "100000" }]);
    await app?.close();
    app = undefined;

    const owner = await boot("OWNER");
    const ownerCash = await owner.http.inject({
      method: "GET",
      url: "/catalog/cash",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${owner.session}` },
    });
    expect(ownerCash.statusCode).toBe(200);
    await app?.close();
    app = undefined;

    const seller = await boot("SELLER", sellerCatalog());
    const customers = await seller.http.inject({
      method: "GET",
      url: "/catalog/customers",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(customers.statusCode).toBe(200);
    const accounts = await seller.http.inject({
      method: "GET",
      url: "/catalog/accounts",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(accounts.statusCode).toBe(200);
    const suppliers = await seller.http.inject({
      method: "GET",
      url: "/catalog/suppliers",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(suppliers.statusCode).toBe(403);
    expect(suppliers.json()).toEqual(CATALOG_FORBIDDEN);
    const cash = await seller.http.inject({
      method: "GET",
      url: "/catalog/cash",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(cash.statusCode).toBe(403);
    expect(cash.json()).toEqual(CATALOG_FORBIDDEN);
  });

  it("hides an unreadable catalog row and does not return the driver error", async () => {
    const broken: CatalogRead = {
      ...sampleCatalog(),
      listCustomers: async () => [{ ...customer, status: "archived" as "active" }],
      readConsolidatedCash: async () => {
        throw new Error("SELECT secret FROM treasury.cash_movement");
      },
      close: async () => {},
    };
    const { http, session } = await boot("ADMIN", broken);
    const customers = await http.inject({
      method: "GET",
      url: "/catalog/customers",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(customers.statusCode).toBe(500);
    expect(JSON.stringify(customers.json())).toBe(
      JSON.stringify({ error: "No pudimos leer el catálogo." }),
    );
    const cash = await http.inject({
      method: "GET",
      url: "/catalog/cash",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(cash.statusCode).toBe(500);
    expect(JSON.stringify(cash.json())).not.toMatch(/secret|cash_movement|archived/);
  });

  it("creates a customer once for the same idempotency key and rejects a seller", async () => {
    const seen: PartyRegistration[] = [];
    const catalog = sampleCatalog();
    catalog.registerParty = async (input) => {
      const previous = seen.find((item) => item.idempotencyKey === input.idempotencyKey);
      if (previous !== undefined && previous.displayName !== input.displayName) {
        throw new IdempotencyConflictError();
      }
      if (previous !== undefined) {
        return {
          replayed: true,
          commandId: previous.commandId,
          result: {
            partyId: previous.partyId,
            displayName: previous.displayName,
            taxId: previous.taxId ?? null,
            customer: previous.customer,
            seller: previous.seller,
            supplier: previous.supplier === true,
            partner: false,
            sellerUserId: previous.sellerUserId ?? null,
          },
        };
      }
      seen.push(input);
      return {
        replayed: false,
        commandId: input.commandId,
        result: {
          partyId: input.partyId,
          displayName: input.displayName,
          taxId: input.taxId ?? null,
          customer: input.customer,
          seller: input.seller,
          supplier: input.supplier === true,
          partner: false,
          sellerUserId: input.sellerUserId ?? null,
        },
      };
    };
    const admin = await boot("ADMIN", catalog);
    const body = {
      partyId: "77777777-7777-4777-8777-777777777777",
      displayName: "Ana",
      customer: true,
      seller: false,
    };
    const missingKey = await admin.http.inject({
      method: "POST",
      url: "/catalog/parties",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}; ${CSRF_COOKIE_NAME}=${admin.csrf}`,
        [CSRF_HEADER]: admin.csrf,
      },
      payload: body,
    });
    expect(missingKey.statusCode).toBe(400);

    const missingCsrf = await admin.http.inject({
      method: "POST",
      url: "/catalog/parties",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}`,
        "idempotency-key": "party-1",
      },
      payload: body,
    });
    expect(missingCsrf.statusCode).toBe(403);
    expect(missingCsrf.json()).toEqual(CSRF_FORBIDDEN);

    const created = await admin.http.inject({
      method: "POST",
      url: "/catalog/parties",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}; ${CSRF_COOKIE_NAME}=${admin.csrf}`,
        [CSRF_HEADER]: admin.csrf,
        "idempotency-key": "party-1",
      },
      payload: body,
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      party: { displayName: "Ana", customer: true, partner: false },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.workspaceId).toBe(WORKSPACE);
    expect(seen[0]?.actorId).toBe(USER);

    const replayed = await admin.http.inject({
      method: "POST",
      url: "/catalog/parties",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}; ${CSRF_COOKIE_NAME}=${admin.csrf}`,
        [CSRF_HEADER]: admin.csrf,
        "idempotency-key": "party-1",
      },
      payload: body,
    });
    expect(replayed.statusCode).toBe(200);
    expect(replayed.json()).toMatchObject({ replayed: true, commandId: seen[0]?.commandId });
    expect(seen).toHaveLength(1);

    const conflict = await admin.http.inject({
      method: "POST",
      url: "/catalog/parties",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}; ${CSRF_COOKIE_NAME}=${admin.csrf}`,
        [CSRF_HEADER]: admin.csrf,
        "idempotency-key": "party-1",
      },
      payload: { ...body, displayName: "Otra" },
    });
    expect(conflict.statusCode).toBe(409);
    expect(JSON.stringify(conflict.json())).not.toMatch(/fingerprint|idempotency key was/);
    await app?.close();
    app = undefined;

    const seller = await boot("SELLER", sellerCatalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: "/catalog/parties",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${seller.session}; ${CSRF_COOKIE_NAME}=${seller.csrf}`,
        [CSRF_HEADER]: seller.csrf,
        "idempotency-key": "party-2",
      },
      payload: body,
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual(CATALOG_FORBIDDEN);
  });

  it("does not echo the command error when canje is asked to move cash", async () => {
    const catalog = sampleCatalog();
    catalog.openFinancialAccount = async () => {
      throw new CommandInputError("canje cancels a receivable without cash");
    };
    const admin = await boot("ADMIN", catalog);
    const response = await admin.http.inject({
      method: "POST",
      url: "/catalog/accounts",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}; ${CSRF_COOKIE_NAME}=${admin.csrf}`,
        [CSRF_HEADER]: admin.csrf,
        "idempotency-key": "account-1",
      },
      payload: {
        accountId: "99999999-9999-4999-8999-999999999999",
        name: "Canje",
        kind: "canje",
        currency: "ARS",
        includedInCash: true,
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Revisá los datos." });
  });

  it("lets an admin read and update the company CUIT", async () => {
    const profile = {
      workspaceId: WORKSPACE,
      legalName: "Taller Norte SRL",
      taxId: null as string | null,
      legalForm: "srl" as const,
      taxCondition: "responsable_inscripto" as const,
      salesVatRate: "0.21" as const,
      issuesInvoiceA: true as const,
      issuesInvoiceB: true as const,
      receivesInvoiceType: "C" as const,
      supplierVatComputable: false as const,
    };
    const catalog = sampleCatalog();
    catalog.readCompanyProfile = async () => profile;
    catalog.updateCompanyProfile = async (input) => {
      profile.legalName = input.legalName;
      profile.taxId = input.taxId;
      return {
        replayed: false,
        commandId: "77777777-7777-4777-8777-777777777777",
        result: profile,
      };
    };
    const operator = await boot("OPERATOR", catalog);
    const refused = await operator.http.inject({
      method: "GET",
      url: "/catalog/company",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${operator.session}` },
    });
    expect(refused.statusCode).toBe(403);
    if (app !== undefined) {
      await app.close();
      app = undefined;
    }
    if (observability !== undefined) {
      await observability.shutdown();
      observability = undefined;
    }

    const admin = await boot("ADMIN", catalog);
    const read = await admin.http.inject({
      method: "GET",
      url: "/catalog/company",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` },
    });
    expect(read.statusCode).toBe(200);
    expect(read.json()).toEqual({ legalName: "Taller Norte SRL", taxId: null });

    const updated = await admin.http.inject({
      method: "PATCH",
      url: "/catalog/company",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${admin.session}; ${CSRF_COOKIE_NAME}=${admin.csrf}`,
        [CSRF_HEADER]: admin.csrf,
        "idempotency-key": "company-1",
      },
      payload: { legalName: "Taller Norte SRL", taxId: "30-71234567-8" },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      company: { legalName: "Taller Norte SRL", taxId: "30-71234567-8" },
    });
  });
});

function sampleCatalog(): CatalogRead {
  return {
    listCustomers: async () => [customer],
    listSellers: async () => [{ ...customer, displayName: "Luis", userId: null }],
    listSuppliers: async () => [],
    listPartners: async () => [],
    readCompanyProfile: async () => null,
    updateCompanyProfile: async () => {
      throw new Error("not used");
    },
    listAccounts: async () => [account],
    listBalances: async () => [{ accountId: ACCOUNT, balanceMinor: "100000" }],
    readConsolidatedCash: async () => "100000",
    resolveSeller: async () => ({ outcome: "absent" }),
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
  };
}

function sellerCatalog(): CatalogRead {
  return {
    ...sampleCatalog(),
    resolveSeller: async (workspaceId, userId) =>
      workspaceId === WORKSPACE && userId === USER
        ? { outcome: "resolved", sellerId: SELLER }
        : { outcome: "absent" },
  };
}

function tracking(seen: string[]): CatalogRead {
  const catalog = sampleCatalog();
  return {
    ...catalog,
    listCustomers: async (workspaceId) => {
      seen.push(workspaceId);
      return catalog.listCustomers(workspaceId);
    },
  };
}

async function boot(
  role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER",
  catalog: CatalogRead = sampleCatalog(),
) {
  const access = createInMemoryPreTenantAccess();
  await seed(access, role);
  const workos = new FakeWorkOSClient();
  workos.registerCode("good", {
    userId: "user_1",
    email: "ada@example.com",
    organizationId: "org_1",
    sessionId: "sid_catalog_1",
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
    catalog,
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
