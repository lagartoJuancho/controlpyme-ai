import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import type {
  BounceInput,
  CheckOutcome,
  CheckRole,
  CheckSession,
  CheckStatus,
  ClearInput,
  DepositInput,
  ReceivedCheckRow,
} from "./types.js";

async function getJson<T>(path: string): Promise<LoadResult<T>> {
  try {
    const response = await fetch(path, { credentials: "same-origin" });
    if (response.status === 401) {
      return { status: "unauthorized" };
    }
    if (response.status === 403) {
      return { status: "forbidden" };
    }
    if (!response.ok) {
      return { status: "error" };
    }
    return { status: "ok", data: (await response.json()) as T };
  } catch {
    return { status: "error" };
  }
}

export function loadChecks(status: CheckStatus | ""): Promise<LoadResult<ReceivedCheckRow[]>> {
  const query = status === "" ? "" : `?status=${encodeURIComponent(status)}`;
  return getJson(`/checks${query}`);
}

export function loadCheckAccounts(): Promise<LoadResult<CatalogAccount[]>> {
  return getJson("/catalog/accounts");
}

export async function loadCheckSession(): Promise<CheckSession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (isCheckRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", role, csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export function depositCheck(csrfToken: string, input: DepositInput): Promise<CheckOutcome> {
  const { checkId, idempotencyKey, depositDate } = input;
  return postCommand(`/checks/${checkId}/deposit`, csrfToken, idempotencyKey, { depositDate });
}

export function clearCheck(csrfToken: string, input: ClearInput): Promise<CheckOutcome> {
  const { checkId, idempotencyKey, financialAccountId, clearDate } = input;
  return postCommand(`/checks/${checkId}/clear`, csrfToken, idempotencyKey, {
    financialAccountId,
    clearDate,
  });
}

export function bounceCheck(csrfToken: string, input: BounceInput): Promise<CheckOutcome> {
  const { checkId, idempotencyKey, bounceDate } = input;
  return postCommand(`/checks/${checkId}/bounce`, csrfToken, idempotencyKey, { bounceDate });
}

function isCheckRole(role: unknown): role is CheckRole {
  return (
    role === "ADMIN" ||
    role === "OPERATOR" ||
    role === "OWNER" ||
    role === "SELLER" ||
    role === "ACCOUNTANT"
  );
}

async function postCommand(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
): Promise<CheckOutcome> {
  try {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify(body),
    });
    if (response.status === 401) {
      return "unauthorized";
    }
    if (response.status === 403) {
      return "forbidden";
    }
    if (response.status === 409) {
      return "conflict";
    }
    if (response.status === 400 || response.status === 422) {
      return "invalid";
    }
    if (!response.ok) {
      return "error";
    }
    return "ok";
  } catch {
    return "error";
  }
}
