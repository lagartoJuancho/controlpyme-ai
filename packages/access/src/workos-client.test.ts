import { describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "./workos-client.js";
import { createWorkOSClient, WorkOSConfigurationError } from "./workos-production-client.js";

describe("FakeWorkOSClient", () => {
  it("returns a registered code only when a PKCE verifier is present", async () => {
    const client = new FakeWorkOSClient();
    client.registerCode("test-code", {
      userId: "user_123",
      email: "test@example.com",
      name: "Test User",
      organizationId: "org_123",
      sessionId: "sess_123",
    });
    await expect(client.verifyAuthCode("test-code", "")).rejects.toThrow("Invalid auth code");
    const result = await client.verifyAuthCode("test-code", "verifier");
    expect(result).toMatchObject({
      userId: "user_123",
      organizationId: "org_123",
      sessionId: "sess_123",
    });
    await expect(client.verifyAuthCode("missing", "verifier")).rejects.toThrow("Invalid auth code");
  });

  it("fails closed when the provider is unavailable", async () => {
    const client = new FakeWorkOSClient();
    client.setFailClosed(true);
    client.registerCode("test-code", {
      userId: "user_123",
      email: "test@example.com",
      organizationId: "org_123",
    });
    await expect(client.verifyAuthCode("test-code", "verifier")).rejects.toThrow(/unavailable/);
  });

  it("puts state and the S256 challenge on the authorization URL", () => {
    const url = new FakeWorkOSClient().getAuthorizationUrl({
      state: "state-1",
      codeChallenge: "challenge-1",
    });
    const parsed = new URL(url);
    expect(parsed.searchParams.get("state")).toBe("state-1");
    expect(parsed.searchParams.get("code_challenge")).toBe("challenge-1");
    expect(parsed.searchParams.get("code_challenge_method")).toBe("S256");
  });
});

describe("createWorkOSClient", () => {
  it("uses the fake only in test and fails closed everywhere else", () => {
    expect(createWorkOSClient({ environment: "test" })).toBeInstanceOf(FakeWorkOSClient);
    expect(() => createWorkOSClient({ environment: "local" })).toThrow(WorkOSConfigurationError);
    expect(() => createWorkOSClient({ environment: "production" })).toThrow(
      /WorkOS configuration is required outside test/,
    );
    expect(() => createWorkOSClient({ environment: "staging" })).toThrow(WorkOSConfigurationError);
  });

  it("builds a production client when the API key was already resolved", () => {
    const client = createWorkOSClient({
      environment: "production",
      workos: {
        apiKey: "resolved-for-test",
        clientId: "client_123",
        redirectUri: "https://app.example/auth/callback",
      },
    });
    const url = client.getAuthorizationUrl({ state: "state-1", codeChallenge: "challenge-1" });
    expect(url).toContain("state-1");
    expect(url).toContain("challenge-1");
    expect(url).not.toContain("resolved-for-test");
  });
});
