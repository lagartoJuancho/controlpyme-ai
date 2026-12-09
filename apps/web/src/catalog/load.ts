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

export function loadPartyCatalog(): Promise<PartyView> {
  return Promise.all([
    getJson<CatalogParty[]>("/catalog/customers"),
    getJson<CatalogSeller[]>("/catalog/sellers"),
    getJson<CatalogParty[]>("/catalog/suppliers"),
  ]).then(([customers, sellers, suppliers]) => ({ customers, sellers, suppliers }));
}
