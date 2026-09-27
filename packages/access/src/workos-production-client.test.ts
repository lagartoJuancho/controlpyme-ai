/**
 * Production WorkOS client tests (with mocks, no live credentials).
 * Security review finding 4: Real WorkOS adapter.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { ProductionWorkOSClient } from "./workos-production-client.js";
import type { WorkOSConfig } from "./workos-production-client.js";

describe("ProductionWorkOSClient", () => {
  let config: WorkOSConfig;

  beforeEach(() => {
    config = {
      apiKey: "test_api_key",
      clientId: "test_client_id",
      redirectUri: "http://localhost:3000/auth/callback",
    };
  });

  it("should fail closed when config is incomplete", () => {
    expect(() => new ProductionWorkOSClient({ ...config, apiKey: "" })).toThrow(
      "WorkOS configuration incomplete",
    );
    expect(() => new ProductionWorkOSClient({ ...config, clientId: "" })).toThrow(
      "WorkOS configuration incomplete",
    );
    expect(() => new ProductionWorkOSClient({ ...config, redirectUri: "" })).toThrow(
      "WorkOS configuration incomplete",
    );
  });

  it("should return null for getSession (placeholder implementation)", async () => {
    const client = new ProductionWorkOSClient(config);
    const result = await client.getSession("access_token_xyz");

    expect(result).toBeNull();
  });

  it("should generate authorization URL", () => {
    const client = new ProductionWorkOSClient(config);
    const url = client.getAuthorizationUrl();

    // The WorkOS SDK will generate a URL; just verify it's a string
    expect(typeof url).toBe("string");
    expect(url.length).toBeGreaterThan(0);
  });
});
