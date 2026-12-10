import type { CatalogAccount, LoadResult } from "../catalog/types.js";
import type {
  CommissionOutcome,
  CommissionRole,
  CommissionSession,
  PaymentInput,
  RateInput,
  SaleCommission,
  SellerRate,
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

export function loadSellerRates(): Promise<LoadResult<SellerRate[]>> {
  return getJson("/commissions/rates");
}

export function loadSaleCommissions(): Promise<LoadResult<SaleCommission[]>> {
  return getJson("/commissions");
}

export type ListedCommissionPayment = {
  paymentId: string;
  paymentDate: string;
  sellerName: string;
  accountName: string;
  amountMinor: string;
  saleLabel: string;
};

export function loadCommissionPayments(): Promise<LoadResult<ListedCommissionPayment[]>> {
  return getJson("/commissions/payments");
}

export function loadCommissionAccounts(): Promise<LoadResult<CatalogAccount[]>> {
  return getJson("/catalog/accounts");
}

export async function loadCommissionSession(): Promise<CommissionSession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (isCommissionRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", role, csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export function setSellerRate(csrfToken: string, input: RateInput): Promise<CommissionOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/commissions/rates", csrfToken, idempotencyKey, body);
}

export function recordCommissionPayment(
  csrfToken: string,
  input: PaymentInput,
): Promise<CommissionOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/commissions/payments", csrfToken, idempotencyKey, body);
}

function isCommissionRole(role: unknown): role is CommissionRole {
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
): Promise<CommissionOutcome> {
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
