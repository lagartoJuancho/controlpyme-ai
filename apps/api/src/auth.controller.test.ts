import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { parseRuntimeConfig } from "@controlpyme/config";
import { FakeWorkOSClient } from "@controlpyme/access";
import {
  createInMemoryPreTenantAccess,
  localDevPilot,
  type InMemoryPreTenantAccess,
} from "@controlpyme/persistence";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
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

function cookieLines(headers: Record<string, unknown>): string[] {
  const raw = headers["set-cookie"];
  if (Array.isArray(raw)) {
    return raw.map(String);
  }
  if (typeof raw === "string") {
    return [raw];
  }
  return [];
}

function cookieValue(headers: Record<string, unknown>, name: string): string {
  const line = cookieLines(headers).find((item) => item.startsWith(`${name}=`));
  if (line === undefined) {
    return "";
  }
  const pair = line.split(";")[0] ?? "";
  return pair.slice(name.length + 1);
}

async function seed(
  access: InMemoryPreTenantAccess,
  status: "ACTIVE" | "INVITED" = "ACTIVE",
  role: "ADMIN" | "SELLER" = "ADMIN",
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
    status,
    authorizationVersion: 3,
  });
}

describe("auth HTTP", () => {
  let app: NestFastifyApplication | undefined;
  let observability: ObservabilityRuntime | undefined;
  const captured: Array<{ message: string; context?: Readonly<Record<string, string>> }> = [];

  afterEach(async () => {
    captured.length = 0;
    if (app !== undefined) {
      await app.close();
      app = undefined;
    }
    if (observability !== undefined) {
      await observability.shutdown();
      observability = undefined;
    }
  });

  async function boot(environment: "test" | "production" = "test") {
    if (observability !== undefined) {
      await observability.shutdown();
    }
    const access = createInMemoryPreTenantAccess();
    const workos = new FakeWorkOSClient();
    observability = startObservability({
      serviceName: "cpy-api",
      environment,
      mode: "disabled",
      errorTracker: {
        captureException(error, context) {
          captured.push({
            message: error instanceof Error ? error.message : String(error),
            context,
          });
        },
      },
    });
    const config = parseRuntimeConfig({
      APP_ENV: environment,
      SERVICE_NAME: "cpy-api",
      HTTP_PORT: "0",
    });
    app = await createApiApp(config, observability, { preTenant: access, workosClient: workos });
    await app.init();
    return { access, workos, http: app.getHttpAdapter().getInstance() };
  }

  it("starts login with state and PKCE and rejects a mismatched state without leaking detail", async () => {
    const { workos, http } = await boot();
    workos.registerCode("good", {
      userId: "user_1",
      email: "ada@example.com",
      organizationId: "org_1",
      sessionId: "sid_login_1",
    });
    const login = await http.inject({ method: "GET", url: "/auth/login" });
    expect(login.statusCode).toBe(302);
    const location = String(login.headers.location);
    const state = new URL(location).searchParams.get("state");
    expect(state).toBeTruthy();
    expect(location).toContain("code_challenge=");
    expect(location).toContain("S256");
    const stateCookie = cookieValue(login.headers, OAUTH_STATE_COOKIE);
    const verifier = cookieValue(login.headers, PKCE_COOKIE);
    expect(stateCookie).toBe(state);
    expect(cookieLines(login.headers).join("\n")).toContain("HttpOnly");
    expect(cookieLines(login.headers).join("\n")).not.toContain("Secure");

    const rejected = await http.inject({
      method: "GET",
      url: "/auth/callback?code=good&state=wrong-state",
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${stateCookie}; ${PKCE_COOKIE}=${verifier}` },
    });
    expect(rejected.statusCode).toBe(401);
    expect(rejected.json()).toEqual({ error: "Authentication failed" });
    expect(JSON.stringify(rejected.json())).not.toMatch(
      /wrong-state|sid_login_1|Invalid auth code/,
    );
    expect(captured.some((item) => item.message.includes("wrong-state"))).toBe(false);
    expect(
      captured.every(
        (item) =>
          item.context?.reason === "authentication_failed" ||
          item.message === "Authentication failed",
      ),
    ).toBe(true);
  });

  it("returns a generic body when WorkOS or identity fails and does not store a provider token", async () => {
    const { access, workos, http } = await boot();
    await seed(access);
    workos.setFailClosed(true);
    const login = await http.inject({ method: "GET", url: "/auth/login" });
    const state = cookieValue(login.headers, OAUTH_STATE_COOKIE);
    const verifier = cookieValue(login.headers, PKCE_COOKIE);
    const failed = await http.inject({
      method: "GET",
      url: `/auth/callback?code=good&state=${encodeURIComponent(state)}`,
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${state}; ${PKCE_COOKIE}=${verifier}` },
    });
    expect(failed.statusCode).toBe(401);
    expect(failed.json()).toEqual({ error: "Authentication failed" });
    expect(JSON.stringify(failed.json())).not.toMatch(/unavailable|simulated|WorkOS/);
    expect(captured.some((item) => JSON.stringify(item).includes("unavailable"))).toBe(false);
    expect(access.listSessions()).toEqual([]);

    workos.setFailClosed(false);
    workos.registerCode("jwt-code", {
      userId: "user_1",
      email: "ada@example.com",
      organizationId: "org_1",
      sessionId: "aaa.bbb.ccc",
    });
    const again = await http.inject({ method: "GET", url: "/auth/login" });
    const nextState = cookieValue(again.headers, OAUTH_STATE_COOKIE);
    const nextVerifier = cookieValue(again.headers, PKCE_COOKIE);
    const tokenAttempt = await http.inject({
      method: "GET",
      url: `/auth/callback?code=jwt-code&state=${encodeURIComponent(nextState)}`,
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${nextState}; ${PKCE_COOKIE}=${nextVerifier}` },
    });
    expect(tokenAttempt.statusCode).toBe(401);
    expect(JSON.stringify(tokenAttempt.json())).not.toContain("aaa.bbb.ccc");
    expect(access.listSessions()).toEqual([]);
  });

  it("sets an HttpOnly session, requires CSRF on logout, and keeps the sid", async () => {
    const { access, workos, http } = await boot();
    await seed(access);
    workos.registerCode("good", {
      userId: "user_1",
      email: "ada@example.com",
      organizationId: "org_1",
      sessionId: "sid_login_1",
    });
    const login = await http.inject({ method: "GET", url: "/auth/login" });
    const state = cookieValue(login.headers, OAUTH_STATE_COOKIE);
    const verifier = cookieValue(login.headers, PKCE_COOKIE);
    const callback = await http.inject({
      method: "GET",
      url: `/auth/callback?code=good&state=${encodeURIComponent(state)}`,
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${state}; ${PKCE_COOKIE}=${verifier}` },
    });
    expect(callback.statusCode).toBe(200);
    const body = callback.json() as { authenticated: boolean; csrfToken: string };
    expect(body.authenticated).toBe(true);
    expect(body).not.toHaveProperty("message");
    const session = cookieValue(callback.headers, SESSION_COOKIE_NAME);
    const csrf = cookieValue(callback.headers, CSRF_COOKIE_NAME);
    expect(csrf).toBe(body.csrfToken);
    expect(
      cookieLines(callback.headers).find((line) => line.startsWith(`${SESSION_COOKIE_NAME}=`)),
    ).toContain("HttpOnly");
    const stored = access.listSessions()[0];
    expect(stored?.externalSessionId).toBe("sid_login_1");
    expect(stored?.tokenHash).toBe(createHash("sha256").update(session).digest("hex"));

    const me = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 3,
      role: "ADMIN",
      capabilities: ["session.use", "access.membership.read", "access.membership.mutate"],
      authAssurance: { level: "session" },
    });

    const conflict = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${session}`,
        "x-workspace-id": "33333333-3333-4333-8333-333333333333",
      },
    });
    expect(conflict.statusCode).toBe(403);

    const malformed = await http.inject({
      method: "GET",
      url: "/auth/me?workspaceId=not-a-uuid",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(malformed.statusCode).toBe(422);

    const ambiguous = await http.inject({
      method: "GET",
      url: `/auth/me?workspaceId=${WORKSPACE}`,
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${session}`,
        "x-workspace-id": "33333333-3333-4333-8333-333333333333",
      },
    });
    expect(ambiguous.statusCode).toBe(422);

    const bound = await http.inject({
      method: "GET",
      url: `/auth/me?workspaceId=${WORKSPACE}`,
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${session}`,
        "x-workspace-id": WORKSPACE,
      },
    });
    expect(bound.statusCode).toBe(200);

    const missing = await http.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toEqual({ error: "Forbidden" });

    const wrong = await http.inject({
      method: "POST",
      url: "/auth/logout",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${session}; ${CSRF_COOKIE_NAME}=${csrf}`,
        [CSRF_HEADER]: "not-the-token",
      },
    });
    expect(wrong.statusCode).toBe(403);
    const still = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(still.statusCode).toBe(200);

    const logout = await http.inject({
      method: "POST",
      url: "/auth/logout",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${session}; ${CSRF_COOKIE_NAME}=${csrf}`,
        [CSRF_HEADER]: csrf,
      },
    });
    expect(logout.statusCode).toBe(200);
    const after = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
    });
    expect(after.statusCode).toBe(401);
    expect(JSON.stringify(after.json())).not.toMatch(/revoked|pg_|error:/);
  });

  it("fails closed for an invited member and a seller, and marks production cookies Secure", async () => {
    const invited = await boot();
    await seed(invited.access, "INVITED");
    invited.workos.registerCode("good", {
      userId: "user_1",
      email: "ada@example.com",
      organizationId: "org_1",
      sessionId: "sid_login_1",
    });
    const login = await invited.http.inject({ method: "GET", url: "/auth/login" });
    const state = cookieValue(login.headers, OAUTH_STATE_COOKIE);
    const verifier = cookieValue(login.headers, PKCE_COOKIE);
    const callback = await invited.http.inject({
      method: "GET",
      url: `/auth/callback?code=good&state=${encodeURIComponent(state)}`,
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${state}; ${PKCE_COOKIE}=${verifier}` },
    });
    expect(callback.statusCode).toBe(401);
    expect(callback.json()).toEqual({ error: "Authentication failed" });
    expect(JSON.stringify(callback.json())).not.toMatch(/INVITED|user_1|org_1/);
    await app?.close();
    app = undefined;

    const seller = await boot();
    await seed(seller.access, "ACTIVE", "SELLER");
    seller.workos.registerCode("good", {
      userId: "user_1",
      email: "ada@example.com",
      organizationId: "org_1",
      sessionId: "sid_login_1",
    });
    const sellerLogin = await seller.http.inject({ method: "GET", url: "/auth/login" });
    const sellerState = cookieValue(sellerLogin.headers, OAUTH_STATE_COOKIE);
    const sellerVerifier = cookieValue(sellerLogin.headers, PKCE_COOKIE);
    const sellerCallback = await seller.http.inject({
      method: "GET",
      url: `/auth/callback?code=good&state=${encodeURIComponent(sellerState)}`,
      headers: { cookie: `${OAUTH_STATE_COOKIE}=${sellerState}; ${PKCE_COOKIE}=${sellerVerifier}` },
    });
    expect(sellerCallback.statusCode).toBe(401);
    expect(JSON.stringify(sellerCallback.json())).not.toMatch(/SELLER|EP-14-008/);
    await app?.close();
    app = undefined;

    const production = await boot("production");
    const secureLogin = await production.http.inject({ method: "GET", url: "/auth/login" });
    expect(cookieLines(secureLogin.headers).join("\n")).toContain("Secure");
  });

  it("does not accept a local role when dev auth is off", async () => {
    const { access, http } = await boot();
    const login = await http.inject({ method: "GET", url: "/auth/login?as=admin" });
    expect(login.statusCode).toBe(302);
    expect(String(login.headers.location)).toContain("code_challenge=");
    expect(access.listSessions()).toEqual([]);
  });

  it("opens a real session for the seeded admin or seller only when local dev auth is on", async () => {
    const access = createInMemoryPreTenantAccess();
    await access.insertWorkspace({
      id: localDevPilot.workspaceId,
      name: localDevPilot.workspaceName,
      workosOrganizationId: localDevPilot.workosOrganizationId,
    });
    await access.insertUser({
      id: localDevPilot.adminUserId,
      workosUserId: localDevPilot.adminWorkosUserId,
      email: localDevPilot.adminEmail,
      name: localDevPilot.adminName,
    });
    await access.insertUser({
      id: localDevPilot.sellerUserId,
      workosUserId: localDevPilot.sellerWorkosUserId,
      email: localDevPilot.sellerEmail,
      name: localDevPilot.sellerName,
    });
    await access.insertMembership({
      userId: localDevPilot.adminUserId,
      workspaceId: localDevPilot.workspaceId,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 1,
    });
    await access.insertMembership({
      userId: localDevPilot.sellerUserId,
      workspaceId: localDevPilot.workspaceId,
      role: "SELLER",
      status: "ACTIVE",
      authorizationVersion: 1,
    });
    observability = startObservability({
      serviceName: "cpy-api",
      environment: "local",
      mode: "disabled",
    });
    const config = parseRuntimeConfig({
      APP_ENV: "local",
      SERVICE_NAME: "cpy-api",
      HTTP_PORT: "0",
      CPY_LOCAL_DEV_AUTH: "true",
    });
    app = await createApiApp(config, observability, {
      preTenant: access,
      catalog: {
        ...createEmptyCatalog(),
        resolveSeller: async (_workspaceId, userId) =>
          userId === localDevPilot.sellerUserId
            ? { outcome: "resolved", sellerId: localDevPilot.sellerPartyId }
            : { outcome: "absent" },
      },
    });
    await app.init();
    const http = app.getHttpAdapter().getInstance();

    const page = await http.inject({ method: "GET", url: "/auth/login" });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("Entrar como administrador");
    expect(page.body).toContain("Entrar como vendedor");
    expect(page.headers.location).toBeUndefined();

    const admin = await http.inject({ method: "GET", url: "/auth/login?as=admin" });
    expect(admin.statusCode).toBe(302);
    expect(admin.headers.location).toBe("/");
    const adminSession = cookieValue(admin.headers, SESSION_COOKIE_NAME);
    const adminCsrf = cookieValue(admin.headers, CSRF_COOKIE_NAME);
    expect(adminSession.length).toBeGreaterThan(20);
    expect(
      cookieLines(admin.headers).find((line) => line.startsWith(`${SESSION_COOKIE_NAME}=`)),
    ).toContain("HttpOnly");
    const adminMe = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${adminSession}; ${CSRF_COOKIE_NAME}=${adminCsrf}`,
      },
    });
    expect(adminMe.statusCode).toBe(200);
    expect(adminMe.json()).toMatchObject({
      userId: localDevPilot.adminUserId,
      workspaceId: localDevPilot.workspaceId,
      role: "ADMIN",
      csrfToken: adminCsrf,
    });

    const seller = await http.inject({ method: "GET", url: "/auth/login?as=seller" });
    expect(seller.statusCode).toBe(302);
    const sellerSession = cookieValue(seller.headers, SESSION_COOKIE_NAME);
    const sellerMe = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${sellerSession}` },
    });
    expect(sellerMe.statusCode).toBe(200);
    expect(sellerMe.json()).toMatchObject({
      userId: localDevPilot.sellerUserId,
      role: "SELLER",
    });

    const unknown = await http.inject({ method: "GET", url: "/auth/login?as=owner" });
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json()).toEqual({ error: "Authentication failed" });
    expect(JSON.stringify(unknown.json())).not.toMatch(/local-dev|Trazzo/);
  });
});
