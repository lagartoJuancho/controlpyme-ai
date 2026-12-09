export type CatalogParty = {
  partyId: string;
  displayName: string;
  taxId: string | null;
  status: "active" | "inactive";
};

export type CatalogSeller = CatalogParty & {
  userId: string | null;
};

export type CatalogAccount = {
  accountId: string;
  name: string;
  kind: "bank" | "cash" | "canje";
  currency: string;
  includedInCash: boolean;
  movesCash: boolean;
  status: "active" | "inactive";
};

export type CatalogBalance = {
  accountId: string;
  balanceMinor: string;
};

export type LoadResult<T> =
  | { status: "ok"; data: T }
  | { status: "unauthorized" }
  | { status: "forbidden" }
  | { status: "error" };

export type CashView = {
  accounts: LoadResult<CatalogAccount[]>;
  balances: LoadResult<CatalogBalance[]>;
  cash: LoadResult<{ balanceMinor: string }>;
};

export type PartyView = {
  customers: LoadResult<CatalogParty[]>;
  sellers: LoadResult<CatalogSeller[]>;
  suppliers: LoadResult<CatalogParty[]>;
};
