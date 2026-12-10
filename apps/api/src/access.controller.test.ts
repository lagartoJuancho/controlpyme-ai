import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  createInMemoryPreTenantAccess,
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
import { createApiApp } from "./server.js";
import { SESSION_COOKIE_NAME } from "./session.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const SECOND = "33333333-3333-4333-8333-333333333333";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("workspace access HTTP", () => {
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

  it("lets an admin invite without calling WorkOS in test and blocks everyone else", async () => {
    const admin = await boot("ADMIN");
    const denied = await admin.inject({
      method: "GET",
      url: "/access/users",
    });
    expect(denied.statusCode).toBe(401);

    const invited = await admin.inject({
      method: "POST",
      url: "/access/invitations",
      headers: admin.headers,
      payload: { email: "sofia@example.com", role: "ACCOUNTANT", displayName: "Sofía" },
    });
    expect(invited.statusCode).toBe(200);
    expect(admin.workos.sentInvitations).toEqual([]);
    expect(invited.json().invitation.workosInvitationId).toMatch(/^local-/);

    const listed = await admin.inject({
      method: "GET",
      url: "/access/users",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().invitations).toHaveLength(1);

    const seller = await boot("SELLER");
    const forbidden = await seller.inject({
      method: "GET",
      url: "/access/users",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(forbidden.statusCode).toBe(403);
  });

  it("refuses to suspend the last active admin and accepts a verified invitation on login", async () => {
    const http = await boot("ADMIN");
    const suspended = await http.inject({
      method: "PATCH",
      url: `/access/users/${USER}/status`,
      headers: http.headers,
      payload: { status: "SUSPENDED" },
    });
    expect(suspended.statusCode).toBe(409);

    await http.access.insertUser({
      id: SECOND,
      workosUserId: "user_2",
      email: "gaston@example.com",
      name: "Gastón",
    });
    await http.access.insertMembership({
      userId: SECOND,
      workspaceId: WORKSPACE,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 1,
    });
    const changed = await http.inject({
      method: "PATCH",
      url: `/access/users/${SECOND}/role`,
      headers: http.headers,
      payload: { role: "ACCOUNTANT" },
    });
    expect(changed.statusCode).toBe(200);

    await http.access.createWorkspaceInvitation({
      id: "55555555-5555-4555-8555-555555555555",
      workspaceId: WORKSPACE,
      email: "sofia@example.com",
      role: "ACCOUNTANT",
      workosInvitationId: "local-sofia",
      invitedByUserId: USER,
    });
    http.workos.registerCode("sofia", {
      userId: "user_sofia",
      email: "sofia@example.com",
      organizationId: "org_1",
      emailVerified: true,
    });
    const sofiaLogin = await http.inject({ method: "GET", url: "/auth/login" });
    const sofia = await http.inject({
      method: "GET",
      url: `/auth/callback?code=sofia&state=${encodeURIComponent(cookieValue(sofiaLogin.headers, OAUTH_STATE_COOKIE))}`,
      headers: {
        cookie: `${OAUTH_STATE_COOKIE}=${cookieValue(sofiaLogin.headers, OAUTH_STATE_COOKIE)}; ${PKCE_COOKIE}=${cookieValue(sofiaLogin.headers, PKCE_COOKIE)}`,
      },
    });
    expect(sofia.statusCode).toBe(302);
    const me = await http.inject({
      method: "GET",
      url: "/auth/me",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${cookieValue(sofia.headers, SESSION_COOKIE_NAME)}`,
      },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().role).toBe("ACCOUNTANT");

    await http.access.createWorkspaceInvitation({
      id: "44444444-4444-4444-8444-444444444444",
      workspaceId: WORKSPACE,
      email: "marcos@example.com",
      role: "SELLER",
      workosInvitationId: "local-marcos",
      invitedByUserId: USER,
    });
    http.workos.registerCode("marcos", {
      userId: "user_marcos",
      email: "marcos@example.com",
      organizationId: "org_1",
      emailVerified: true,
    });
    const login = await http.inject({ method: "GET", url: "/auth/login" });
    const callback = await http.inject({
      method: "GET",
      url: `/auth/callback?code=marcos&state=${encodeURIComponent(cookieValue(login.headers, OAUTH_STATE_COOKIE))}`,
      headers: {
        cookie: `${OAUTH_STATE_COOKIE}=${cookieValue(login.headers, OAUTH_STATE_COOKIE)}; ${PKCE_COOKIE}=${cookieValue(login.headers, PKCE_COOKIE)}`,
      },
    });
    expect(callback.statusCode).toBe(302);
    const pending = await http.access.listWorkspaceAccess(WORKSPACE);
    const marcos = pending.members.find((member) => member.email === "marcos@example.com");
    expect(marcos?.role).toBe("SELLER");
    expect(http.access.sellerPartyFor(WORKSPACE, marcos?.userId ?? "")).toEqual(expect.any(String));
    expect(
      pending.invitations.some(
        (item) => item.email === "marcos@example.com" && item.status === "pending",
      ),
    ).toBe(false);
  });
});

async function boot(role: "ADMIN" | "SELLER") {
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
    sessionId: "sid_access_1",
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
    catalog: {
      ...createEmptyCatalog(),
      resolveSeller: async (workspaceId, userId) => {
        const linked = access.sellerPartyFor(workspaceId, userId);
        if (linked !== null) {
          return { outcome: "resolved" as const, sellerId: linked };
        }
        return role === "SELLER"
          ? { outcome: "resolved" as const, sellerId: "44444444-4444-4444-8444-444444444444" }
          : { outcome: "absent" as const };
      },
    },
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
  const session = cookieValue(callback.headers, SESSION_COOKIE_NAME);
  const csrf = cookieValue(callback.headers, CSRF_COOKIE_NAME);
  return {
    access,
    workos,
    inject: http.inject.bind(http),
    session,
    headers: {
      cookie: `${SESSION_COOKIE_NAME}=${session}; ${CSRF_COOKIE_NAME}=${csrf}`,
      [CSRF_HEADER]: csrf,
    },
  };
}

async function seed(access: InMemoryPreTenantAccess, role: "ADMIN" | "SELLER") {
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
  if (role === "SELLER") {
    access.linkSeller(WORKSPACE, USER);
  }
}

function cookieValue(headers: Record<string, unknown>, name: string): string {
  const raw = headers["set-cookie"];
  const lines = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? [raw] : [];
  const line = lines.find((item) => item.startsWith(`${name}=`));
  return line === undefined ? "" : (line.split(";")[0] ?? "").slice(name.length + 1);
}
