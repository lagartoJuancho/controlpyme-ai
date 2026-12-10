import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import type {
  CollectionInput,
  ConfirmedSaleRow,
  ProposalCorrectionInput,
  ProposalInput,
  ProposalResolutionInput,
  SaleInput,
  SaleProposalRow,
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

export function loadCollections(): Promise<LoadResult<ListedCollection[]>> {
  return getJson("/sales/collections");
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
