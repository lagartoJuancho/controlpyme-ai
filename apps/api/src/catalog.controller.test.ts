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
import { createApiApp } from "./server.js";
import { CATALOG_FORBIDDEN } from "./role.guard.js";
import { OAUTH_STATE_COOKIE, PKCE_COOKIE } from "./auth.controller.js";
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
});

function sampleCatalog(): CatalogRead {
  return {
    listCustomers: async () => [customer],
    listSellers: async () => [{ ...customer, displayName: "Luis", userId: null }],
    listSuppliers: async () => [],
    listAccounts: async () => [account],
    listBalances: async () => [{ accountId: ACCOUNT, balanceMinor: "100000" }],
    readConsolidatedCash: async () => "100000",
    resolveSeller: async () => ({ outcome: "absent" }),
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
  expect(callback.statusCode).toBe(200);
  return { http, session: cookieValue(callback.headers, SESSION_COOKIE_NAME) };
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
