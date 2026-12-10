import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import type {
  OpeningInput,
  OpeningRow,
  TransferInput,
  TransferRow,
  TreasuryRole,
  TreasurySession,
  WithdrawalInput,
  WithdrawalRow,
} from "./types.js";

export type TreasuryOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "error";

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

export type CashbookRow = {
  movementId: string;
  movementDate: string;
  kind:
    | "opening"
    | "collection"
    | "check_clearance"
    | "expense_payment"
    | "commission_payment"
    | "transfer"
    | "partner_withdrawal";
  description: string;
  counterparty: string;
  accountId: string;
  accountName: string;
  direction: "in" | "out";
  amountMinor: string;
  balanceMinor: string;
};

export function loadCashbook(query: {
  accountId: string;
  from: string;
  to: string;
}): Promise<LoadResult<CashbookRow[]>> {
  const params = new URLSearchParams();
  if (query.accountId !== "") {
    params.set("accountId", query.accountId);
  }
  if (query.from !== "") {
    params.set("from", query.from);
  }
  if (query.to !== "") {
    params.set("to", query.to);
  }
  const suffix = params.size === 0 ? "" : `?${params.toString()}`;
  return getJson(`/treasury/movements${suffix}`);
}

export function loadOpenings(): Promise<LoadResult<OpeningRow[]>> {
  return getJson("/treasury/openings");
}

export function loadWithdrawals(): Promise<LoadResult<WithdrawalRow[]>> {
  return getJson("/treasury/withdrawals");
}

export function loadTransfers(): Promise<LoadResult<TransferRow[]>> {
  return getJson("/treasury/transfers");
}

export function loadTreasuryPartners(): Promise<LoadResult<CatalogParty[]>> {
  return getJson("/treasury/partners");
}

export function loadTreasuryAccounts(): Promise<LoadResult<CatalogAccount[]>> {
  return getJson("/catalog/accounts");
}

export async function loadTreasurySession(): Promise<TreasurySession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (isTreasuryRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", role, csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export function recordOpening(csrfToken: string, input: OpeningInput): Promise<TreasuryOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/treasury/openings", csrfToken, idempotencyKey, body);
}

export function recordWithdrawal(
  csrfToken: string,
  input: WithdrawalInput,
): Promise<TreasuryOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/treasury/withdrawals", csrfToken, idempotencyKey, body);
}

export function recordTransfer(csrfToken: string, input: TransferInput): Promise<TreasuryOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/treasury/transfers", csrfToken, idempotencyKey, body);
}

function isTreasuryRole(role: unknown): role is TreasuryRole {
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
): Promise<TreasuryOutcome> {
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
    if (response.status === 200) {
      return "ok";
    }
    if (response.status === 400) {
      return "invalid";
    }
    if (response.status === 409) {
      return "conflict";
    }
    if (response.status === 401 || response.status === 403) {
      return "forbidden";
    }
    return "error";
  } catch {
    return "error";
  }
}
