import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import type {
  CollectionInput,
  ConfirmedSaleRow,
  SaleInput,
  SalesRole,
  SalesSession,
} from "./types.js";

export type SalesOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "error";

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

export function loadSales(): Promise<LoadResult<ConfirmedSaleRow[]>> {
  return getJson("/sales");
}

export function loadSaleCustomers(): Promise<LoadResult<CatalogParty[]>> {
  return getJson("/catalog/customers");
}

export function loadSaleSellers(): Promise<LoadResult<CatalogSeller[]>> {
  return getJson("/catalog/sellers");
}

export function loadSaleAccounts(): Promise<LoadResult<CatalogAccount[]>> {
  return getJson("/catalog/accounts");
}

export async function loadSalesSession(): Promise<SalesSession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (isSalesRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", role, csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export function confirmSale(csrfToken: string, input: SaleInput): Promise<SalesOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/sales", csrfToken, idempotencyKey, body);
}

export function recordCollection(csrfToken: string, input: CollectionInput): Promise<SalesOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/sales/collections", csrfToken, idempotencyKey, body);
}

function isSalesRole(role: unknown): role is SalesRole {
  return role === "ADMIN" || role === "OPERATOR" || role === "OWNER" || role === "SELLER";
}

async function postCommand(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
): Promise<SalesOutcome> {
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
