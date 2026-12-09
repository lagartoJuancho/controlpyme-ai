import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  CommissionError,
  IdempotencyConflictError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type CommissionPaymentRecording,
  type InMemoryPreTenantAccess,
  type SellerCommissionRateChange,
} from "@controlpyme/persistence";
import { createEmptyCatalog } from "./catalog-memory.js";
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
const SELLER = "44444444-4444-4444-8444-444444444444";
const COMMISSION = "88888888-8888-4888-8888-888888888888";
const PAYMENT = "99999999-9999-4999-8999-999999999999";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";
const COMMAND = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MOVEMENT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("commission HTTP", () => {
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

  it("lists rates and commissions, and a seller only asks for that seller", async () => {
    const seen: Array<string | null> = [];
    const http = await boot(
      "SELLER",
      catalog({
        listSellerCommissionRates: async (_workspaceId, sellerPartyId) => {
          seen.push(sellerPartyId);
          return [{ sellerPartyId: SELLER, displayName: "Ada", commissionPercent: "10" }];
        },
        listSaleCommissions: async (_workspaceId, sellerPartyId) => {
          seen.push(sellerPartyId);
          return [listed()];
        },
      }),
    );
    const rates = await http.inject({
      method: "GET",
      url: "/commissions/rates",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    const rows = await http.inject({
      method: "GET",
      url: "/commissions",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(rates.statusCode).toBe(200);
    expect(rates.json()).toEqual([
      { sellerPartyId: SELLER, displayName: "Ada", commissionPercent: "10" },
    ]);
    expect(rows.statusCode).toBe(200);
    expect(rows.json()).toEqual([listed()]);
    expect(seen).toEqual([SELLER, SELLER]);
  });

  it("lets an admin set a percent and pay, and refuses owner and seller writes", async () => {
    const rates: SellerCommissionRateChange[] = [];
    const payments: CommissionPaymentRecording[] = [];
    const http = await boot(
      "ADMIN",
      catalog({
        setSellerCommissionRate: async (input) => {
          rates.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              sellerPartyId: input.sellerPartyId,
              displayName: "Ada",
              commissionPercent: input.commissionPercent,
            },
          };
        },
        recordCommissionPayment: async (input) => {
          payments.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              paymentId: input.paymentId,
              saleCommissionId: input.saleCommissionId,
              sellerPartyId: SELLER,
              financialAccountId: input.financialAccountId,
              accountKind: "cash" as const,
              currency: "ARS" as const,
              amountMinor: input.amountMinor,
              paymentDate: input.paymentDate,
              accruedAmountMinor: "10000",
              paidAmountMinor: input.amountMinor,
              pendingAmountMinor: "6000",
              cashMoved: true as const,
              cashMovementId: MOVEMENT,
              expenseGenerated: false as const,
              vatCreditGenerated: false as const,
            },
          };
        },
      }),
    );
    const headers = writeHeaders(http);
    const missing = await http.inject({
      method: "POST",
      url: "/commissions/rates",
      headers,
      payload: { sellerPartyId: SELLER, commissionPercent: "10" },
    });
    expect(missing.statusCode).toBe(400);

    const saved = await http.inject({
      method: "POST",
      url: "/commissions/rates",
      headers: { ...headers, "idempotency-key": "rate-10" },
      payload: { sellerPartyId: SELLER, commissionPercent: "10" },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({
      replayed: false,
      seller: { sellerPartyId: SELLER, commissionPercent: "10" },
    });
    expect(rates[0]).toMatchObject({
      workspaceId: WORKSPACE,
      actorId: USER,
      idempotencyKey: "rate-10",
      sellerPartyId: SELLER,
      commissionPercent: "10",
    });

    const paid = await http.inject({
      method: "POST",
      url: "/commissions/payments",
      headers: { ...headers, "idempotency-key": "pay-40" },
      payload: {
        paymentId: PAYMENT,
        saleCommissionId: COMMISSION,
        financialAccountId: ACCOUNT,
        amountMinor: "4000",
        paymentDate: "2026-12-09",
        currency: "ARS",
      },
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json()).toMatchObject({
      payment: {
        amountMinor: "4000",
        cashMoved: true,
        expenseGenerated: false,
        vatCreditGenerated: false,
      },
    });
    expect(payments[0]?.idempotencyKey).toBe("pay-40");

    const owner = await boot("OWNER", catalog());
    const refused = await owner.inject({
      method: "POST",
      url: "/commissions/rates",
      headers: { ...writeHeaders(owner), "idempotency-key": "owner" },
      payload: { sellerPartyId: SELLER, commissionPercent: "10" },
    });
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual(CATALOG_FORBIDDEN);

    const seller = await boot("SELLER", catalog());
    const sellerPay = await seller.inject({
      method: "POST",
      url: "/commissions/payments",
      headers: { ...writeHeaders(seller), "idempotency-key": "seller" },
      payload: {
        paymentId: PAYMENT,
        saleCommissionId: COMMISSION,
        financialAccountId: ACCOUNT,
        amountMinor: "1",
        paymentDate: "2026-12-09",
        currency: "ARS",
      },
    });
    expect(sellerPay.statusCode).toBe(403);
    expect(sellerPay.json()).toEqual(CATALOG_FORBIDDEN);
  });

  it("requires CSRF and maps domain and idempotency failures", async () => {
    const http = await boot(
      "OPERATOR",
      catalog({
        setSellerCommissionRate: async () => {
          throw new CommissionError("only an active admin or operator can change commissions");
        },
        recordCommissionPayment: async () => {
          throw new IdempotencyConflictError();
        },
      }),
    );
    const bare = await http.inject({
      method: "POST",
      url: "/commissions/rates",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${http.session}`,
        "idempotency-key": "no-csrf",
      },
      payload: { sellerPartyId: SELLER, commissionPercent: "10" },
    });
    expect(bare.statusCode).toBe(403);
    expect(bare.json()).toEqual(CSRF_FORBIDDEN);

    const domain = await http.inject({
      method: "POST",
      url: "/commissions/rates",
      headers: { ...writeHeaders(http), "idempotency-key": "domain" },
      payload: { sellerPartyId: SELLER, commissionPercent: "10" },
    });
    expect(domain.statusCode).toBe(422);
    expect(domain.json()).toEqual({ error: "No se pudo guardar." });

    const conflict = await http.inject({
      method: "POST",
      url: "/commissions/payments",
      headers: { ...writeHeaders(http), "idempotency-key": "conflict" },
      payload: {
        paymentId: PAYMENT,
        saleCommissionId: COMMISSION,
        financialAccountId: ACCOUNT,
        amountMinor: "1",
        paymentDate: "2026-12-09",
        currency: "ARS",
      },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Esa clave ya se usó con otros datos." });

    const invalid = await http.inject({
      method: "POST",
      url: "/commissions/rates",
      headers: { ...writeHeaders(http), "idempotency-key": "bad" },
      payload: { sellerPartyId: SELLER, commissionPercent: "101" },
    });
    expect(invalid.statusCode).toBe(400);
  });
});

function listed() {
  return {
    saleCommissionId: COMMISSION,
    saleId: "77777777-7777-4777-8777-777777777777",
    saleDate: "2026-12-01",
    description: "Mesada",
    sellerPartyId: SELLER,
    sellerName: "Ada",
    netAmountMinor: "100000",
    commissionPercent: "10",
    accruedAmountMinor: "10000",
    paidAmountMinor: "0",
    pendingAmountMinor: "10000",
  };
}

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
    sessionId: "sid_commission_1",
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
  expect(callback.statusCode).toBe(200);
  return {
    http,
    inject: http.inject.bind(http),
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
