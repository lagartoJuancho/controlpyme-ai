import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import { DocumentIntakeError, type CatalogRead } from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { createEmptyCatalog } from "./catalog-memory.js";
import { createApiApp } from "./server.js";
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER,
  OAUTH_STATE_COOKIE,
  PKCE_COOKIE,
} from "./auth.controller.js";
import { SESSION_COOKIE_NAME } from "./session.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("telegram link HTTP", () => {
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

  it("issues one code for an uploader and for an accountant", async () => {
    const issued: string[] = [];
    const catalog = {
      ...createEmptyCatalog(),
      issueTelegramLinkCode: async () => {
        issued.push(USER);
        return { code: "ABCD2345", expiresAt: "2026-12-11T12:10:00.000Z" };
      },
      readTelegramLinkStatus: async () => ({
        linked: false,
        externalUsername: null,
        linkedAt: null,
      }),
      revokeTelegramLink: async () => {
        issued.push("revoked");
      },
    } as unknown as CatalogRead;
    const admin = await boot("ADMIN", catalog, true);
    const status = await admin.http.inject({
      method: "GET",
      url: "/messaging/telegram/status",
      headers: { cookie: sessionCookie(admin) },
    });
    expect(status.statusCode).toBe(200);
    expect(status.json()).toMatchObject({
      configured: true,
      botUsername: "ControlPymeBot",
      linked: false,
    });
    const code = await admin.http.inject({
      method: "POST",
      url: "/messaging/telegram/link-code",
      headers: writeHeaders(admin),
      payload: {},
    });
    expect(code.statusCode).toBe(200);
    expect(code.json()).toMatchObject({ code: "ABCD2345", botUsername: "ControlPymeBot" });
    const removed = await admin.http.inject({
      method: "DELETE",
      url: "/messaging/telegram/link",
      headers: writeHeaders(admin),
    });
    expect(removed.statusCode).toBe(200);
    const accountant = await boot("ACCOUNTANT", catalog, false);
    const contadora = await accountant.http.inject({
      method: "POST",
      url: "/messaging/telegram/link-code",
      headers: writeHeaders(accountant),
      payload: {},
    });
    expect(contadora.statusCode).toBe(200);
    expect(issued).toEqual([USER, "revoked", USER]);
  });

  it("hides a revoked upload permission as forbidden", async () => {
    const catalog = {
      ...createEmptyCatalog(),
      readTelegramLinkStatus: async () => {
        throw new DocumentIntakeError("document actor is not allowed to upload");
      },
    } as unknown as CatalogRead;
    const seller = await boot("OPERATOR", catalog, false);
    const status = await seller.http.inject({
      method: "GET",
      url: "/messaging/telegram/status",
      headers: { cookie: sessionCookie(seller) },
    });
    expect(status.statusCode).toBe(403);
  });
});

function writeHeaders(session: { session: string; csrf: string }) {
  return {
    cookie: sessionCookie(session),
    [CSRF_HEADER]: session.csrf,
  };
}

function sessionCookie(session: { session: string; csrf: string }) {
  return `${SESSION_COOKIE_NAME}=${session.session}; ${CSRF_COOKIE_NAME}=${session.csrf}`;
}

async function boot(
  role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT",
  catalogRead: CatalogRead,
  configured: boolean,
) {
  if (app !== undefined) {
    await app.close();
  }
  if (observability !== undefined) {
    await observability.shutdown();
  }
  const { createInMemoryPreTenantAccess } = await import("@controlpyme/persistence");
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
    sessionId: "sid_telegram_1",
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
    CPY_TELEGRAM_BOT_USERNAME: "ControlPymeBot",
  });
  app = await createApiApp(config, observability, {
    preTenant: access,
    workosClient: workos,
    catalog: catalogRead,
    ...(configured ? { telegramBot: { token: "not-used", poll: false } } : {}),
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
