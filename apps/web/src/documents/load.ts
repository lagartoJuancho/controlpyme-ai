import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import type {
  DocumentRole,
  DocumentRow,
  DocumentSession,
  LinkInput,
  MovementInput,
  PendingReview,
  UploadInput,
} from "./types.js";

export type DocumentOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "too-large" | "error";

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

export function loadDocuments(): Promise<LoadResult<DocumentRow[]>> {
  return getJson("/documents");
}

export function loadPendingReviews(): Promise<LoadResult<PendingReview[]>> {
  return getJson("/documents/reviews");
}

export function loadDocumentCustomers(): Promise<LoadResult<CatalogParty[]>> {
  return getJson("/catalog/customers");
}

export function loadDocumentSellers(): Promise<LoadResult<CatalogSeller[]>> {
  return getJson("/catalog/sellers");
}

export function loadDocumentSuppliers(): Promise<LoadResult<CatalogParty[]>> {
  return getJson("/catalog/suppliers");
}

export function loadDocumentAccounts(): Promise<LoadResult<CatalogAccount[]>> {
  return getJson("/catalog/accounts");
}

export async function loadDocumentSession(): Promise<DocumentSession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (isDocumentRole(role) && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", role, csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export function uploadDocument(csrfToken: string, input: UploadInput): Promise<DocumentOutcome> {
  const body = new FormData();
  body.set("documentId", input.documentId);
  body.set("blobId", input.blobId);
  body.set("classification", input.classification);
  if (input.subjectType !== undefined && input.subjectId !== undefined) {
    body.set("subjectType", input.subjectType);
    body.set("subjectId", input.subjectId);
  }
  body.set("file", input.file, input.filename);
  return send("/documents", csrfToken, input.idempotencyKey, body);
}

export function linkReview(
  csrfToken: string,
  reviewItemId: string,
  input: LinkInput,
): Promise<DocumentOutcome> {
  return sendJson(`/documents/reviews/${reviewItemId}/link`, csrfToken, input.idempotencyKey, {
    linkId: input.linkId,
    subjectType: input.subjectType,
    subjectId: input.subjectId,
  });
}

export function discardReview(
  csrfToken: string,
  reviewItemId: string,
  idempotencyKey: string,
): Promise<DocumentOutcome> {
  return sendJson(`/documents/reviews/${reviewItemId}/discard`, csrfToken, idempotencyKey, {});
}

export function reprocessDocument(
  csrfToken: string,
  documentId: string,
  idempotencyKey: string,
): Promise<DocumentOutcome> {
  return sendJson(`/documents/${documentId}/reprocess`, csrfToken, idempotencyKey, {});
}

export function createMovement(
  csrfToken: string,
  reviewItemId: string,
  input: MovementInput,
): Promise<DocumentOutcome> {
  return sendJson(
    `/documents/reviews/${reviewItemId}/movements`,
    csrfToken,
    input.idempotencyKey,
    movementBody(input),
  );
}

function movementBody(input: MovementInput): unknown {
  if (input.kind === "sale_proposal" || input.kind === "sale") {
    const draft = {
      ...(input.kind === "sale" ? { saleId: input.subjectId } : { proposalId: input.subjectId }),
      customerPartyId: input.customerPartyId,
      sellerPartyId: input.sellerPartyId,
      description: input.description,
      saleDate: input.operationDate,
      dueDate: input.dueDate,
      expectedCashDate: input.expectedDate,
      currency: "ARS",
      netAmountMinor: input.netAmountMinor,
    };
    return input.kind === "sale"
      ? { kind: "sale", linkId: input.linkId, sale: draft }
      : { kind: "sale_proposal", proposal: draft };
  }
  if (input.kind === "expense") {
    return {
      kind: "expense",
      linkId: input.linkId,
      expense: {
        expenseId: input.subjectId,
        supplierPartyId: input.supplierPartyId,
        description: input.description,
        expenseDate: input.operationDate,
        dueDate: input.dueDate,
        expectedPaymentDate: input.expectedDate,
        currency: "ARS",
        invoiceKind: input.invoiceKind ?? "C",
        ...(input.invoiceKind === "A"
          ? { netAmountMinor: input.netAmountMinor, vatAmountMinor: input.vatAmountMinor }
          : { totalAmountMinor: input.amountMinor }),
      },
    };
  }
  if (input.kind === "collection") {
    return {
      kind: "collection",
      linkId: input.linkId,
      collection: {
        collectionId: input.subjectId,
        customerPartyId: input.customerPartyId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        collectionDate: input.operationDate,
        currency: "ARS",
        allocations: [],
      },
    };
  }
  return {
    kind: "payment",
    linkId: input.linkId,
    payment: {
      paymentId: input.subjectId,
      supplierPartyId: input.supplierPartyId,
      financialAccountId: input.financialAccountId,
      amountMinor: input.amountMinor,
      paymentDate: input.operationDate,
      currency: "ARS",
      allocations: [],
    },
  };
}

function isDocumentRole(role: unknown): role is DocumentRole {
  return (
    role === "ADMIN" ||
    role === "OPERATOR" ||
    role === "OWNER" ||
    role === "SELLER" ||
    role === "ACCOUNTANT"
  );
}

async function send(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: FormData,
): Promise<DocumentOutcome> {
  return post(path, csrfToken, idempotencyKey, body);
}

async function sendJson(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
): Promise<DocumentOutcome> {
  return post(path, csrfToken, idempotencyKey, JSON.stringify(body), "application/json");
}

async function post(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: BodyInit,
  contentType?: string,
): Promise<DocumentOutcome> {
  try {
    const headers: Record<string, string> = {
      "idempotency-key": idempotencyKey,
      "x-csrf-token": csrfToken,
    };
    if (contentType !== undefined) {
      headers["content-type"] = contentType;
    }
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers,
      body,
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
    if (response.status === 413) {
      return "too-large";
    }
    if (response.status === 401 || response.status === 403) {
      return "forbidden";
    }
    return "error";
  } catch {
    return "error";
  }
}
