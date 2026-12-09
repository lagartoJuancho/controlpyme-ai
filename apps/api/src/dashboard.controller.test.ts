import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  CommandInputError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type InMemoryPreTenantAccess,
  type OperationalDashboard,
  type OperationalDashboardQuery,
} from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { OAUTH_STATE_COOKIE, PKCE_COOKIE } from "./auth.controller.js";
import { createEmptyCatalog } from "./catalog-memory.js";
import { createApiApp } from "./server.js";
import { SESSION_COOKIE_NAME } from "./session.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const SELLER = "44444444-4444-4444-8444-444444444444";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("dashboard HTTP", () => {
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

  it("requires a session and a real date range", async () => {
    const http = await boot(
      "OPERATOR",
      catalog(async () => workspace("2026-12-01", "2026-12-09")),
    );
    const anonymous = await http.inject({
      method: "GET",
      url: "/dashboard?from=2026-12-01&to=2026-12-09",
    });
    expect(anonymous.statusCode).toBe(401);

    const missing = await http.inject({
      method: "GET",
      url: "/dashboard",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(missing.statusCode).toBe(400);
    expect(missing.json()).toEqual({ error: "Revisá el rango de fechas." });

    const impossible = await http.inject({
      method: "GET",
      url: "/dashboard?from=2026-02-31&to=2026-03-01",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(impossible.statusCode).toBe(400);

    const reversed = await http.inject({
      method: "GET",
      url: "/dashboard?from=2026-12-10&to=2026-12-01",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(reversed.statusCode).toBe(400);
  });

  it("shows the company to admin, operator and owner", async () => {
    for (const role of ["ADMIN", "OPERATOR", "OWNER"] as const) {
      const seen: OperationalDashboardQuery[] = [];
      const http = await boot(
        role,
        catalog(async (query) => {
          seen.push(query);
          return workspace(query.from, query.to);
        }),
      );
      const response = await http.inject({
        method: "GET",
        url: "/dashboard?from=2026-12-01&to=2026-12-09",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        scope: "workspace",
        economicExpenseAmountMinor: "18000",
        cashIncludedAmountMinor: "150000",
        pendingReviewCount: 1,
      });
      expect(seen).toEqual([
        { workspaceId: WORKSPACE, from: "2026-12-01", to: "2026-12-09", sellerPartyId: null },
      ]);
    }
  });

  it("limits a seller to that seller's sales and collections", async () => {
    const seen: OperationalDashboardQuery[] = [];
    let associated = true;
    const http = await boot(
      "SELLER",
      catalog(
        async (query) => {
          seen.push(query);
          return seller(query.from, query.to);
        },
        () => (associated ? { outcome: "resolved", sellerId: SELLER } : { outcome: "absent" }),
      ),
    );
    const response = await http.inject({
      method: "GET",
      url: "/dashboard?from=2026-12-01&to=2026-12-31",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(seller("2026-12-01", "2026-12-31"));
    expect(seen[0]?.sellerPartyId).toBe(SELLER);

    associated = false;
    const denied = await http.inject({
      method: "GET",
      url: "/dashboard?from=2026-12-01&to=2026-12-31",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual({ outcome: "unauthorized", reason: "seller_scope_unresolved" });
  });

  it("maps an unreadable projection to a failed read", async () => {
    const http = await boot(
      "ADMIN",
      catalog(async () => {
        throw new CommandInputError("from is not a calendar date");
      }),
    );
    const response = await http.inject({
      method: "GET",
      url: "/dashboard?from=2026-12-01&to=2026-12-01",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Revisá el rango de fechas." });
  });
});

function catalog(
  read: CatalogRead["readOperationalDashboard"],
  resolveSeller: CatalogRead["resolveSeller"] = async () => ({ outcome: "absent" }),
): CatalogRead {
  return { ...createEmptyCatalog(), readOperationalDashboard: read, resolveSeller };
}

function workspace(from: string, to: string): OperationalDashboard {
  return {
    currency: "ARS",
    from,
    to,
    scope: "workspace",
    sales: {
      netAmountMinor: "300000",
      vatAmountMinor: "63000",
      totalAmountMinor: "363000",
      invoiced: false,
    },
    collectedAmountMinor: "90000",
    receivableOpenAmountMinor: "363500",
    commissions: { accruedAmountMinor: "0", paidAmountMinor: "0", pendingAmountMinor: "0" },
    checksInPortfolioAmountMinor: "0",
    withholdingsAmountMinor: "0",
    economicExpenseAmountMinor: "18000",
    paidAmountMinor: "5000",
    payableOpenAmountMinor: "15100",
    cashAccounts: [
      {
        accountId: "66666666-6666-4666-8666-666666666666",
        name: "Efectivo local",
        kind: "cash",
        includedInCash: true,
        balanceMinor: "150000",
      },
    ],
    cashIncludedAmountMinor: "150000",
    estimatedVat: {
      basis: "uninvoiced_sales",
      debitAmountMinor: "63000",
      creditAmountMinor: "2100",
      netAmountMinor: "60900",
    },
    partnerWithdrawalsAmountMinor: "20000",
    partnerWithdrawalsUsdAmountMinor: "20",
    partnerWithdrawalsMissingQuoteCount: 1,
    pendingReviewCount: 1,
    pendingProposalCount: 1,
  };
}

function seller(from: string, to: string): OperationalDashboard {
  return {
    currency: "ARS",
    from,
    to,
    scope: "seller",
    sales: {
      netAmountMinor: "100000",
      vatAmountMinor: "21000",
      totalAmountMinor: "121000",
      invoiced: false,
    },
    collectedAmountMinor: "60000",
    receivableOpenAmountMinor: "121500",
    commissions: { accruedAmountMinor: "10000", paidAmountMinor: "0", pendingAmountMinor: "10000" },
    checksInPortfolioAmountMinor: "0",
    withholdingsAmountMinor: "0",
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
    sessionId: "sid_dashboard_1",
  });
  observability = startObservability({
    serviceName: "cpy-api",
    environment: "test",
    mode: "disabled",
  });
  const config = parseRuntimeConfig({ APP_ENV: "test", SERVICE_NAME: "cpy-api", HTTP_PORT: "0" });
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
    inject: http.inject.bind(http),
    session: cookieValue(callback.headers, SESSION_COOKIE_NAME),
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
