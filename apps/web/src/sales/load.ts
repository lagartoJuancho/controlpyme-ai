import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import type {
  CollectionInput,
  ConfirmedSaleRow,
  InvoiceRegistrationInput,
  ProposalCorrectionInput,
  ProposalInput,
  ProposalResolutionInput,
  SaleInput,
  SaleProposalRow,
  SalesRole,
  SalesSession,
} from "./types.js";

export type SalesOutcome = "ok" | "invalid" | "conflict" | "locked" | "forbidden" | "error";

/** A command outcome and, for a rejected transition, the message the server explains. */
export type SalesCommandResult = { outcome: SalesOutcome; message?: string };

export type SalesPeriod = { year: string; month: string };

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

export function loadSales(period?: SalesPeriod): Promise<LoadResult<ConfirmedSaleRow[]>> {
  return getJson(withPeriod("/sales", period));
}

export type ListedCollection = {
  collectionId: string;
  collectionDate: string;
  instrument: "cash" | "transfer" | "check" | "canje";
  customerName: string;
  accountName: string | null;
  amountMinor: string;
  withholdingAmountMinor: string;
  appliedAmountMinor: string;
  saleLabel: string;
};

export function loadCollections(period?: SalesPeriod): Promise<LoadResult<ListedCollection[]>> {
  return getJson(withPeriod("/sales/collections", period));
}

export function loadSaleProposals(): Promise<LoadResult<SaleProposalRow[]>> {
  return getJson("/sales/proposals");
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
    const body = (await response.json()) as {
      role?: unknown;
      csrfToken?: unknown;
      scopes?: unknown;
    };
    const role = body.role;
    const sellerId = sellerPartyId(body.scopes);
    if (isSalesRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return {
        status: "ready",
        role,
        csrfToken: body.csrfToken,
        ...(sellerId === undefined ? {} : { sellerPartyId: sellerId }),
      };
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

export function submitSaleProposal(csrfToken: string, input: ProposalInput): Promise<SalesOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/sales/proposals", csrfToken, idempotencyKey, body);
}

export function correctSaleProposal(
  csrfToken: string,
  input: ProposalCorrectionInput,
): Promise<SalesOutcome> {
  const { proposalId, idempotencyKey, ...body } = input;
  return postCommand(`/sales/proposals/${proposalId}/corrections`, csrfToken, idempotencyKey, body);
}

export function confirmSaleProposal(
  csrfToken: string,
  input: ProposalResolutionInput,
): Promise<SalesOutcome> {
  const { proposalId, idempotencyKey, expectedVersion } = input;
  return postCommand(`/sales/proposals/${proposalId}/confirm`, csrfToken, idempotencyKey, {
    expectedVersion,
  });
}

export function rejectSaleProposal(
  csrfToken: string,
  input: ProposalResolutionInput,
): Promise<SalesOutcome> {
  const { proposalId, idempotencyKey, expectedVersion } = input;
  return postCommand(`/sales/proposals/${proposalId}/reject`, csrfToken, idempotencyKey, {
    expectedVersion,
  });
}

/** Attaches the invoice to a pending sale. The collection does not change. */
export function registerSaleInvoice(
  csrfToken: string,
  input: InvoiceRegistrationInput,
): Promise<SalesCommandResult> {
  return sendCommand(
    `/sales/${input.saleId}/invoice`,
    csrfToken,
    input.idempotencyKey,
    input.invoice,
    "POST",
  );
}

export function recordCollection(csrfToken: string, input: CollectionInput): Promise<SalesOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/sales/collections", csrfToken, idempotencyKey, body);
}

function sellerPartyId(scopes: unknown): string | undefined {
  if (!Array.isArray(scopes)) {
    return undefined;
  }
  for (const scope of scopes) {
    if (
      scope !== null &&
      typeof scope === "object" &&
      "kind" in scope &&
      scope.kind === "seller" &&
      "sellerId" in scope &&
      typeof scope.sellerId === "string"
    ) {
      return scope.sellerId;
    }
  }
  return undefined;
}

function isSalesRole(role: unknown): role is SalesRole {
  return (
    role === "ADMIN" ||
    role === "OPERATOR" ||
    role === "OWNER" ||
    role === "SELLER" ||
    role === "ACCOUNTANT"
  );
}

export function correctSale(csrfToken: string, input: SaleInput): Promise<SalesOutcome> {
  const { saleId, idempotencyKey, ...body } = input;
  return postCommand(`/sales/${saleId}`, csrfToken, idempotencyKey, body, "PATCH");
}

export function voidSale(
  csrfToken: string,
  input: { saleId: string; idempotencyKey: string; reason?: string },
): Promise<SalesOutcome> {
  return postCommand(
    `/sales/${input.saleId}/void`,
    csrfToken,
    input.idempotencyKey,
    input.reason === undefined ? {} : { reason: input.reason },
    "POST",
  );
}

function withPeriod(path: string, period: SalesPeriod | undefined): string {
  if (period === undefined || period.year === "") {
    return path;
  }
  const params = new URLSearchParams({ year: period.year });
  if (period.month !== "" && period.month !== "all") {
    params.set("month", period.month);
  }
  return `${path}?${params.toString()}`;
}

async function postCommand(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
  method: "POST" | "PATCH" = "POST",
): Promise<SalesOutcome> {
  return (await sendCommand(path, csrfToken, idempotencyKey, body, method)).outcome;
}

async function sendCommand(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
  method: "POST" | "PATCH" = "POST",
): Promise<SalesCommandResult> {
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
      const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
      const error = typeof payload?.error === "string" ? payload.error : "";
      if (error.includes("cobros") || error.includes("cheques")) {
        return { outcome: "locked" };
      }
      if (error !== "" && !error.includes("clave")) {
        return { outcome: "conflict", message: error };
      }
      return { outcome: "conflict" };
    }
    if (response.status === 401 || response.status === 403) {
      return { outcome: "forbidden" };
    }
    return { outcome: "error" };
  } catch {
    return { outcome: "error" };
  }
}
