/**
 * WorkOS client boundary (D-ARCH-348, D-ARCH-349).
 * WorkOS authenticates; ControlPyme authorizes from PostgreSQL.
 * Issue #65.
 */

export interface WorkOSAuthResult {
  userId: string;
  email: string;
  name?: string;
  organizationId: string;
  sessionId?: string;
}

export interface AuthorizationUrlParams {
  state: string;
  codeChallenge: string;
}

/**
 * WorkOS client. The real adapter uses @workos-inc/node. Tests use the fake.
 * There is no session refresh against a stored provider token.
 */
export interface IWorkOSClient {
  verifyAuthCode(code: string, codeVerifier: string): Promise<WorkOSAuthResult>;
  getAuthorizationUrl(params: AuthorizationUrlParams): string;
}

/**
 * Fake WorkOS client for APP_ENV=test. It must not be the fallback outside test.
 */
export class FakeWorkOSClient implements IWorkOSClient {
  private codes = new Map<string, WorkOSAuthResult>();
  private shouldFailClosed = false;

  registerCode(code: string, result: WorkOSAuthResult): void {
    this.codes.set(code, result);
  }

  setFailClosed(fail: boolean): void {
    this.shouldFailClosed = fail;
  }

  async verifyAuthCode(code: string, codeVerifier: string): Promise<WorkOSAuthResult> {
    if (this.shouldFailClosed) {
      throw new Error("WorkOS provider unavailable (simulated)");
    }
    if (!codeVerifier) {
      throw new Error("Invalid auth code");
    }
    const result = this.codes.get(code);
    if (!result) {
      throw new Error("Invalid auth code");
    }
    return result;
  }

  getAuthorizationUrl(params: AuthorizationUrlParams): string {
    const url = new URL("https://authkit.test/authorize");
    url.searchParams.set("provider", "authkit");
    url.searchParams.set("state", params.state);
    url.searchParams.set("code_challenge", params.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  }
}
