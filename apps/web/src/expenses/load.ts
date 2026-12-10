import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import type {
  ExpenseInput,
  ExpenseRole,
  ExpenseRow,
  ExpenseSession,
  PaymentInput,
} from "./types.js";

export type ExpenseOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "error";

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

export function loadExpenses(): Promise<LoadResult<ExpenseRow[]>> {
  return getJson("/expenses");
}

export type ListedExpensePayment = {
  paymentId: string;
  paymentDate: string;
  supplierName: string;
  accountName: string;
  amountMinor: string;
  expenseLabel: string;
};

export function loadExpensePayments(): Promise<LoadResult<ListedExpensePayment[]>> {
  return getJson("/expenses/payments");
}

export function loadExpenseSuppliers(): Promise<LoadResult<CatalogParty[]>> {
  return getJson("/catalog/suppliers");
}

export function loadExpenseAccounts(): Promise<LoadResult<CatalogAccount[]>> {
  return getJson("/catalog/accounts");
}

export async function loadExpenseSession(): Promise<ExpenseSession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (isExpenseRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", role, csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export function confirmExpense(csrfToken: string, input: ExpenseInput): Promise<ExpenseOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/expenses", csrfToken, idempotencyKey, body);
}

export function recordPayment(csrfToken: string, input: PaymentInput): Promise<ExpenseOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/expenses/payments", csrfToken, idempotencyKey, body);
}

function isExpenseRole(role: unknown): role is ExpenseRole {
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
): Promise<ExpenseOutcome> {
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
