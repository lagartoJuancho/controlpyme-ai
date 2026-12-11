import type {
  CashView,
  CatalogAccount,
  CatalogBalance,
  CatalogParty,
  CatalogSeller,
  LoadResult,
  PartyView,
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

export function loadCashPosition(): Promise<CashView> {
  return Promise.all([
    getJson<CatalogAccount[]>("/catalog/accounts"),
    getJson<CatalogBalance[]>("/catalog/balances"),
    getJson<{ balanceMinor: string }>("/catalog/cash"),
  ]).then(([accounts, balances, cash]) => ({ accounts, balances, cash }));
}

export type CreateOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "error";

export type WriteSession = { status: "ready"; csrfToken: string } | { status: "hidden" };

export async function loadWriteSession(): Promise<WriteSession> {
  try {
    const response = await fetch("/auth/me", { credentials: "same-origin" });
    if (!response.ok) {
      return { status: "hidden" };
    }
    const body = (await response.json()) as { role?: unknown; csrfToken?: unknown };
    const role = body.role;
    if (role === "ADMIN" && typeof body.csrfToken === "string" && body.csrfToken.length > 0) {
      return { status: "ready", csrfToken: body.csrfToken };
    }
    return { status: "hidden" };
  } catch {
    return { status: "hidden" };
  }
}

export type CompanyProfileView = {
  legalName: string;
  taxId: string | null;
};

export type CompanyLoad =
  | { status: "ok"; data: CompanyProfileView }
  | { status: "missing" }
  | { status: "forbidden" }
  | { status: "error" };

export async function loadCompanyProfile(): Promise<CompanyLoad> {
  try {
    const response = await fetch("/catalog/company", { credentials: "same-origin" });
    if (response.status === 401 || response.status === 403) {
      return { status: "forbidden" };
    }
    if (response.status === 404) {
      return { status: "missing" };
    }
    if (!response.ok) {
      return { status: "error" };
    }
    return { status: "ok", data: (await response.json()) as CompanyProfileView };
  } catch {
    return { status: "error" };
  }
}

export function updateCompanyProfile(
  csrfToken: string,
  input: { idempotencyKey: string; legalName: string; taxId: string | null },
): Promise<CreateOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/catalog/company", csrfToken, idempotencyKey, body, "PATCH");
}

export function createParty(
  csrfToken: string,
  input: {
    partyId: string;
    idempotencyKey: string;
    displayName: string;
    taxId?: string;
    customer: boolean;
    seller: boolean;
    supplier: boolean;
  },
): Promise<CreateOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/catalog/parties", csrfToken, idempotencyKey, body);
}

export function createPartner(
  csrfToken: string,
  input: { partyId: string; idempotencyKey: string; displayName: string; taxId?: string },
): Promise<CreateOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/catalog/partners", csrfToken, idempotencyKey, body);
}

export function createAccount(
  csrfToken: string,
  input: {
    accountId: string;
    idempotencyKey: string;
    name: string;
    kind: "bank" | "cash" | "canje";
    currency: string;
    includedInCash: boolean;
  },
): Promise<CreateOutcome> {
  const { idempotencyKey, ...body } = input;
  return postCommand("/catalog/accounts", csrfToken, idempotencyKey, body);
}

async function postCommand(
  path: string,
  csrfToken: string,
  idempotencyKey: string,
  body: unknown,
  method: "POST" | "PATCH" = "POST",
): Promise<CreateOutcome> {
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

export function loadPartyCatalog(): Promise<PartyView> {
  return Promise.all([
    getJson<CatalogParty[]>("/catalog/customers"),
    getJson<CatalogSeller[]>("/catalog/sellers"),
    getJson<CatalogParty[]>("/catalog/suppliers"),
  ]).then(([customers, sellers, suppliers]) => ({ customers, sellers, suppliers }));
}
