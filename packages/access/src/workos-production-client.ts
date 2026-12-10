/**
 * Production WorkOS AuthKit client (@workos-inc/node).
 * Provider tokens are not persisted. external session id is the WorkOS sid, or nothing.
 * Issue #65.
 */

import { WorkOS } from "@workos-inc/node";
import {
  FakeWorkOSClient,
  type AuthorizationUrlParams,
  type IWorkOSClient,
  type WorkOSAuthResult,
} from "./workos-client.js";

export interface WorkOSConfig {
  apiKey: string;
  clientId: string;
  redirectUri: string;
}

export class WorkOSConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkOSConfigurationError";
  }
}

export class WorkOSAuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkOSAuthenticationError";
  }
}

const SID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export type WorkOsAuthenticationResponse = {
  user: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    emailVerified?: boolean;
  };
  organizationId?: string | null;
  accessToken: string;
  impersonator?: unknown;
};

/**
 * Read the WorkOS session id from an access-token payload without trusting the signature.
 * The token itself is never a session id.
 */
export function workOsSessionIdFromAccessToken(accessToken: string): string | null {
  const parts = accessToken.split(".");
  const payload = parts[1];
  if (parts.length < 2 || payload === undefined || payload.length === 0) {
    return null;
  }
  try {
    const json = Buffer.from(payload, "base64url").toString("utf8");
    const parsed = JSON.parse(json) as { sid?: unknown };
    if (typeof parsed.sid === "string" && SID_PATTERN.test(parsed.sid)) {
      return parsed.sid;
    }
    return null;
  } catch {
    return null;
  }
}

export function mapWorkOsAuthentication(response: WorkOsAuthenticationResponse): WorkOSAuthResult {
  if (response.impersonator) {
    throw new WorkOSAuthenticationError("WorkOS impersonation not permitted");
  }
  if (!response.organizationId) {
    throw new WorkOSAuthenticationError("WorkOS authentication did not include an organization");
  }
  const sid = workOsSessionIdFromAccessToken(response.accessToken);
  const name = `${response.user.firstName ?? ""} ${response.user.lastName ?? ""}`.trim();
  return {
    userId: response.user.id,
    email: response.user.email,
    ...(name.length > 0 ? { name } : {}),
    organizationId: response.organizationId,
    emailVerified: response.user.emailVerified === true,
    ...(sid === null ? {} : { sessionId: sid }),
  };
}

export class ProductionWorkOSClient implements IWorkOSClient {
  private readonly workos: WorkOS;
  private readonly clientId: string;
  private readonly redirectUri: string;

  constructor(config: WorkOSConfig) {
    if (!config.apiKey || !config.clientId || !config.redirectUri) {
      throw new WorkOSConfigurationError(
        "WorkOS configuration incomplete: apiKey, clientId, and redirectUri are required",
      );
    }
    this.workos = new WorkOS(config.apiKey);
    this.clientId = config.clientId;
    this.redirectUri = config.redirectUri;
  }

  async verifyAuthCode(code: string, codeVerifier: string): Promise<WorkOSAuthResult> {
    if (!code || !codeVerifier) {
      throw new WorkOSAuthenticationError("WorkOS authentication failed");
    }
    try {
      const response = await this.workos.userManagement.authenticateWithCode({
        code,
        clientId: this.clientId,
        codeVerifier,
      });
      return mapWorkOsAuthentication(response);
    } catch (error) {
      if (error instanceof WorkOSAuthenticationError) {
        throw error;
      }
      throw new WorkOSAuthenticationError("WorkOS authentication failed");
    }
  }

  async sendInvitation(input: { email: string; organizationId: string }): Promise<{ id: string }> {
    const invitation = await this.workos.userManagement.sendInvitation({
      email: input.email,
      organizationId: input.organizationId,
    });
    if (typeof invitation.id !== "string" || invitation.id.length === 0) {
      throw new WorkOSAuthenticationError("WorkOS invitation failed");
    }
    return { id: invitation.id };
  }

  async revokeInvitation(invitationId: string): Promise<void> {
    await this.workos.userManagement.revokeInvitation(invitationId);
  }

  getAuthorizationUrl(params: AuthorizationUrlParams): string {
    return this.workos.userManagement.getAuthorizationUrl({
      provider: "authkit",
      clientId: this.clientId,
      redirectUri: this.redirectUri,
      state: params.state,
      codeChallenge: params.codeChallenge,
      codeChallengeMethod: "S256",
    });
  }
}

export function createWorkOSClient(input: {
  environment: "local" | "test" | "staging" | "production";
  workos?: { clientId: string; redirectUri: string; apiKey: string };
}): IWorkOSClient {
  if (!input.workos) {
    if (input.environment === "test") {
      return new FakeWorkOSClient();
    }
    throw new WorkOSConfigurationError(
      "WorkOS configuration is required outside test (WORKOS_CLIENT_ID, WORKOS_REDIRECT_URI, WORKOS_API_KEY_SECRET_REF)",
    );
  }
  return new ProductionWorkOSClient(input.workos);
}
