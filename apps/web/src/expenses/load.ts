import type { CatalogAccount, CatalogParty, LoadResult } from "../catalog/types.js";
import type {
  ExpenseInput,
  ExpenseRole,
  ExpenseRow,
  ExpenseSession,
  MonthlyRecurring,
  PaymentInput,
  RecurringTemplate,
  RecurringTemplateInput,
} from "./types.js";

export type ExpenseOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "error";

/** A command outcome and the reason the server gives when it refuses (for example an inactive template). */
export type ExpenseCommandResult = { outcome: ExpenseOutcome; message?: string };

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

/** Partners who can have paid an expense out of pocket. */
export function loadExpensePartners(): Promise<LoadResult<CatalogParty[]>> {
  return getJson("/treasury/partners");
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

export function loadRecurringTemplates(): Promise<LoadResult<RecurringTemplate[]>> {
  return getJson("/expenses/fixed-templates");
}

export function loadMonthlyRecurring(
  year: string,
  month: string,
): Promise<LoadResult<MonthlyRecurring>> {
  return getJson(
    `/expenses/fixed-templates/monthly?${new URLSearchParams({ year, month }).toString()}`,
  );
}

export function confirmExpense(
  csrfToken: string,
  input: ExpenseInput,
): Promise<ExpenseCommandResult> {
  const { idempotencyKey, ...body } = input;
  return sendCommand("/expenses", csrfToken, idempotencyKey, body, "POST");
}

/** Creates a template (POST, the client names its id) or replaces it (PATCH, the id is in the path). */
export function saveRecurringTemplate(
  csrfToken: string,
  input: RecurringTemplateInput,
  mode: "create" | "update",
): Promise<ExpenseCommandResult> {
  const { idempotencyKey, templateId, ...fields } = input;
  if (mode === "create") {
    return sendCommand(
      "/expenses/fixed-templates",
      csrfToken,
      idempotencyKey,
      { templateId, ...fields },
      "POST",
    );
  }
  return sendCommand(
    `/expenses/fixed-templates/${templateId}`,
    csrfToken,
    idempotencyKey,
    fields,
    "PATCH",
  );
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
  return (await sendCommand(path, csrfToken, idempotencyKey, body, "POST")).outcome;
}

async function sendCommand(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
  method: "POST" | "PATCH",
): Promise<ExpenseCommandResult> {
  try {
    const response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
        "x-csrf-token": csrfToken,
      },
      body: JSON.stringify(body),
    });
    if (response.status === 200) {
      return { outcome: "ok" };
    }
    if (response.status === 400) {
      return { outcome: "invalid" };
    }
    if (response.status === 409) {
      return { outcome: "conflict" };
    }
    if (response.status === 401 || response.status === 403) {
      return { outcome: "forbidden" };
    }
    if (response.status === 422) {
      const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
      return {
        outcome: "error",
        ...(typeof payload?.error === "string" ? { message: payload.error } : {}),
      };
    }
    return { outcome: "error" };
  } catch {
    return { outcome: "error" };
  }
}
