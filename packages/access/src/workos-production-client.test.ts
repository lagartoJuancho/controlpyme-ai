import { describe, expect, it, vi } from "vitest";

vi.mock("@workos-inc/node", () => {
  class WorkOS {
    readonly userManagement = {
      authenticateWithCode: vi.fn(async () => {
        throw new Error("provider said sk_live_secret and code=abc");
      }),
      getAuthorizationUrl: vi.fn(
        (params: { state?: string; codeChallenge?: string; codeChallengeMethod?: string }) =>
          `https://authkit.example/authorize?state=${params.state ?? ""}&code_challenge=${params.codeChallenge ?? ""}&code_challenge_method=${params.codeChallengeMethod ?? ""}`,
      ),
    };

    constructor(readonly apiKey: string) {}
  }
  return { WorkOS };
});

import {
  mapWorkOsAuthentication,
  ProductionWorkOSClient,
  WorkOSAuthenticationError,
  WorkOSConfigurationError,
  workOsSessionIdFromAccessToken,
} from "./workos-production-client.js";

function accessToken(payload: unknown): string {
  const header = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

describe("WorkOS session id extraction", () => {
  it("reads a sid and never returns the access token", () => {
    const token = accessToken({ sid: "session_abc" });
    expect(workOsSessionIdFromAccessToken(token)).toBe("session_abc");
    expect(workOsSessionIdFromAccessToken("not-a-jwt")).toBeNull();
    expect(workOsSessionIdFromAccessToken(accessToken({ sid: "has.dots" }))).toBeNull();
    expect(workOsSessionIdFromAccessToken(accessToken({}))).toBeNull();
    expect(workOsSessionIdFromAccessToken("a.%%%")).toBeNull();
  });

  it("maps authentication without persisting the provider token", () => {
    const token = accessToken({ sid: "session_abc" });
    const mapped = mapWorkOsAuthentication({
      user: { id: "user_1", email: "ada@example.com", firstName: "Ada", lastName: null },
      organizationId: "org_1",
      accessToken: token,
    });
    expect(mapped.sessionId).toBe("session_abc");
    expect(mapped.name).toBe("Ada");
    expect(JSON.stringify(mapped)).not.toContain(token);

    const withoutSid = mapWorkOsAuthentication({
      user: { id: "user_1", email: "ada@example.com" },
      organizationId: "org_1",
      accessToken: "opaque-provider-token",
    });
    expect(withoutSid.sessionId).toBeUndefined();
    expect(JSON.stringify(withoutSid)).not.toContain("opaque-provider-token");
  });

  it("fails closed on impersonation and a missing organization", () => {
    const token = accessToken({ sid: "session_abc" });
    expect(() =>
      mapWorkOsAuthentication({
        user: { id: "user_1", email: "ada@example.com" },
        organizationId: "org_1",
        accessToken: token,
        impersonator: { email: "ops@example.com" },
      }),
    ).toThrow(WorkOSAuthenticationError);
    expect(() =>
      mapWorkOsAuthentication({
        user: { id: "user_1", email: "ada@example.com" },
        organizationId: "",
        accessToken: token,
      }),
    ).toThrow(/organization/);
  });
});

describe("ProductionWorkOSClient", () => {
  const config = {
    apiKey: "test_api_key",
    clientId: "test_client_id",
    redirectUri: "http://localhost:3000/auth/callback",
  };

  it("fails closed when config is incomplete", () => {
    expect(() => new ProductionWorkOSClient({ ...config, apiKey: "" })).toThrow(
      WorkOSConfigurationError,
    );
    expect(() => new ProductionWorkOSClient({ ...config, clientId: "" })).toThrow(
      /configuration incomplete/,
    );
    expect(() => new ProductionWorkOSClient({ ...config, redirectUri: "" })).toThrow(
      WorkOSConfigurationError,
    );
  });

  it("puts state and PKCE on the authorization URL and does not embed the API key", () => {
    const client = new ProductionWorkOSClient(config);
    const url = client.getAuthorizationUrl({ state: "state-1", codeChallenge: "challenge-1" });
    expect(url).toContain("state-1");
    expect(url).toContain("challenge-1");
    expect(url).toContain("S256");
    expect(url).not.toContain(config.apiKey);
  });

  it("replaces provider failures with a generic authentication error", async () => {
    const client = new ProductionWorkOSClient(config);
    await expect(client.verifyAuthCode("", "verifier")).rejects.toThrow(WorkOSAuthenticationError);
    try {
      await client.verifyAuthCode("code", "verifier");
      throw new Error("expected authentication to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(WorkOSAuthenticationError);
      expect((error as Error).message).toBe("WorkOS authentication failed");
      expect((error as Error).message).not.toContain("sk_live_secret");
      expect((error as Error).message).not.toContain("code=abc");
    }
  });
});
