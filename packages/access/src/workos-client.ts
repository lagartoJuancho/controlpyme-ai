/**
 * WorkOS client boundary (D-ARCH-348, D-ARCH-349).
 * WorkOS authenticates; ControlPyme authorizes from PostgreSQL.
 * Issue #65.
 */

/**
 * WorkOS authentication result.
 */
export interface WorkOSAuthResult {
  userId: string;
  email: string;
  name?: string;
  organizationId: string;
  sessionId?: string;
}

/**
 * WorkOS client interface.
 * Real implementation uses @workos-inc/node; tests use fake.
 */
export interface IWorkOSClient {
  /**
   * Verify authentication code and return user/organization info.
   * Fails closed on provider errors (D-ARCH requirement: provider outage never becomes success).
   */
  verifyAuthCode(code: string): Promise<WorkOSAuthResult>;

  /**
   * Get session info by session ID.
   * Returns null if session not found or invalid.
   */
  getSession(sessionId: string): Promise<WorkOSAuthResult | null>;
}

/**
 * Fake WorkOS client for tests (no live credentials required).
 */
export class FakeWorkOSClient implements IWorkOSClient {
  private sessions = new Map<string, WorkOSAuthResult>();
  private codes = new Map<string, WorkOSAuthResult>();
  private shouldFailClosed = false;

  /**
   * Register a code for testing.
   */
  registerCode(code: string, result: WorkOSAuthResult): void {
    this.codes.set(code, result);
    if (result.sessionId) {
      this.sessions.set(result.sessionId, result);
    }
  }

  /**
   * Make the fake fail closed (provider outage simulation).
   */
  setFailClosed(fail: boolean): void {
    this.shouldFailClosed = fail;
  }

  async verifyAuthCode(code: string): Promise<WorkOSAuthResult> {
    if (this.shouldFailClosed) {
      throw new Error("WorkOS provider unavailable (simulated)");
    }

    const result = this.codes.get(code);
    if (!result) {
      throw new Error("Invalid auth code");
    }

    return result;
  }

  async getSession(sessionId: string): Promise<WorkOSAuthResult | null> {
    if (this.shouldFailClosed) {
      throw new Error("WorkOS provider unavailable (simulated)");
    }

    return this.sessions.get(sessionId) || null;
  }
}
