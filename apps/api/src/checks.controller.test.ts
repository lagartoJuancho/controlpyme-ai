import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  CheckError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type CheckDeposit,
  type InMemoryPreTenantAccess,
} from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER,
  OAUTH_STATE_COOKIE,
  PKCE_COOKIE,
} from "./auth.controller.js";
import { createEmptyCatalog } from "./catalog-memory.js";
import { CSRF_FORBIDDEN } from "./csrf.guard.js";
import { CATALOG_FORBIDDEN } from "./role.guard.js";
import { createApiApp } from "./server.js";
import { SESSION_COOKIE_NAME } from "./session.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const SELLER = "44444444-4444-4444-8444-444444444444";
const CHECK = "88888888-8888-4888-8888-888888888888";
const COMMAND = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("checks HTTP", () => {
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

  it("lists only the seller's checks", async () => {
    const seen: Array<string | null> = [];
    const http = await boot(
      "SELLER",
      catalog({
        listReceivedChecks: async (_workspaceId, sellerPartyId) => {
          seen.push(sellerPartyId);
          return [listed()];
        },
      }),
    );
    const response = await http.inject({
      method: "GET",
      url: "/checks?status=in_portfolio",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([listed()]);
    expect(seen).toEqual([SELLER]);
  });

  it("lets an operator deposit and refuses owner, seller and a cleared bounce", async () => {
    const deposits: CheckDeposit[] = [];
    const http = await boot(
      "OPERATOR",
      catalog({
        depositReceivedCheck: async (input) => {
          deposits.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              checkId: input.checkId,
              status: "deposited",
              depositDate: input.depositDate,
              cashMoved: false,
            },
          };
        },
        bounceReceivedCheck: async () => {
          throw new CheckError("a cleared check cannot bounce");
        },
      }),
    );
    const deposited = await http.inject({
      method: "POST",
      url: `/checks/${CHECK}/deposit`,
      headers: { ...writeHeaders(http), "idempotency-key": "deposit-1" },
      payload: { depositDate: "2026-12-10" },
    });
    expect(deposited.statusCode).toBe(200);
    expect(deposited.json().check).toMatchObject({ status: "deposited", cashMoved: false });
    expect(deposits[0]?.checkId).toBe(CHECK);

    const bounced = await http.inject({
      method: "POST",
      url: `/checks/${CHECK}/bounce`,
      headers: { ...writeHeaders(http), "idempotency-key": "bounce-1" },
      payload: { bounceDate: "2026-12-11" },
    });
    expect(bounced.statusCode).toBe(422);

    const missing = await http.inject({
      method: "POST",
      url: `/checks/${CHECK}/deposit`,
      headers: { cookie: `${SESSION_COOKIE_NAME}=${http.session}` },
      payload: { depositDate: "2026-12-10" },
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toEqual(CSRF_FORBIDDEN);

    const owner = await boot("OWNER", catalog());
    const refused = await owner.inject({
      method: "POST",
      url: `/checks/${CHECK}/deposit`,
      headers: { ...writeHeaders(owner), "idempotency-key": "deposit-owner" },
      payload: { depositDate: "2026-12-10" },
    });
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual(CATALOG_FORBIDDEN);

    const seller = await boot("SELLER", catalog());
    const sellerWrite = await seller.inject({
      method: "POST",
      url: `/checks/${CHECK}/clear`,
      headers: { ...writeHeaders(seller), "idempotency-key": "clear-seller" },
      payload: { financialAccountId: ACCOUNT, clearDate: "2026-12-12" },
    });
    expect(sellerWrite.statusCode).toBe(403);
  });
});

function listed() {
  return {
    checkId: CHECK,
    collectionId: "77777777-7777-4777-8777-777777777777",
    customerPartyId: "55555555-5555-4555-8555-555555555555",
    customerName: "Cliente",
    sellerName: "Ada",
    saleLabel: "Mesada",
    checkNumber: "5544",
    issuerBank: "Nación",
    issueDate: null,
    dueDate: "2026-12-20",
    currency: "ARS",
    amountMinor: "100000",
    withholdingAmountMinor: "21000",
    withholdingKind: "iibb",
    receivableAppliedAmountMinor: "121000",
    status: "in_portfolio",
    collectionDate: "2026-12-09",
    depositDate: null,
    clearDate: null,
    bounceDate: null,
    clearedFinancialAccountId: null,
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
    sessionId: "sid_checks_1",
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
