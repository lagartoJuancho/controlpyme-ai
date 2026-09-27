/**
 * Production WorkOS client using @workos-inc/node SDK.
 * Issue #65 security review finding 4.
 */

import { WorkOS } from "@workos-inc/node";
import type { IWorkOSClient, WorkOSAuthResult } from "./workos-client.js";

/**
 * WorkOS configuration (from environment/secrets).
 */
export interface WorkOSConfig {
  apiKey: string;
  clientId: string;
  redirectUri: string;
}

/**
 * Production WorkOS client.
 * Uses @workos-inc/node SDK for server-side WorkOS AuthKit integration.
 * Fails closed on missing config or provider errors.
 */
export class ProductionWorkOSClient implements IWorkOSClient {
  private readonly workos: WorkOS;
  private readonly clientId: string;
  private readonly redirectUri: string;

  constructor(config: WorkOSConfig) {
    if (!config.apiKey || !config.clientId || !config.redirectUri) {
      throw new Error(
        "WorkOS configuration incomplete: apiKey, clientId, and redirectUri are required",
      );
    }

    this.workos = new WorkOS(config.apiKey);
    this.clientId = config.clientId;
    this.redirectUri = config.redirectUri;
  }

  /**
   * Verify authentication code with WorkOS and return user/organization info.
   * Fails closed on provider errors or invalid codes.
   */
  async verifyAuthCode(code: string): Promise<WorkOSAuthResult> {
    try {
      // Exchange code for user info via WorkOS SDK
      const { user, organizationId, accessToken, impersonator } =
        await this.workos.userManagement.authenticateWithCode({
          code,
          clientId: this.clientId,
        });

      // Fail closed if impersonation (unless explicitly allowed by policy)
      if (impersonator) {
        throw new Error("WorkOS impersonation not permitted");
      }

      // Extract user/organization from WorkOS response
      return {
        userId: user.id,
        email: user.email,
        name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || undefined,
        organizationId: organizationId || "",
        sessionId: accessToken, // Use access token as external session ID
      };
    } catch (error) {
      // Fail closed: provider error or invalid code
      throw new Error(
        `WorkOS authentication failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /**
   * Get session info by session ID (access token).
   * Returns null if session not found or invalid.
   */
  async getSession(sessionId: string): Promise<WorkOSAuthResult | null> {
    try {
      // WorkOS SDK doesn't have authenticateWithAccessToken in the current version
      // This is a placeholder implementation; real version would verify the token
      // For #65, we primarily use verifyAuthCode and this is for future session refresh
      return null;
    } catch {
      // Session invalid or expired
      return null;
    }
  }

  /**
   * Get authorization URL for WorkOS login.
   */
  getAuthorizationUrl(): string {
    return this.workos.userManagement.getAuthorizationUrl({
      provider: "authkit",
      clientId: this.clientId,
      redirectUri: this.redirectUri,
    });
  }
}
