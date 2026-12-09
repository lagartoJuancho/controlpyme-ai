export type CollectionState = "pending" | "partial" | "collected";

export type ConfirmedSaleRow = {
  saleId: string;
  customerPartyId: string;
  sellerPartyId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  currency: string;
  netAmountMinor: string;
  vatAmountMinor: string;
  totalAmountMinor: string;
  collectionState: CollectionState;
  receivableOpenAmountMinor: string;
};

export type SaleInput = {
  saleId: string;
  idempotencyKey: string;
  customerPartyId: string;
  sellerPartyId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  expectedCashDate: string;
  currency: string;
  netAmountMinor: string;
};

export type CollectionInput = {
  collectionId: string;
  idempotencyKey: string;
  customerPartyId: string;
  financialAccountId: string;
  amountMinor: string;
  collectionDate: string;
  currency: string;
  note?: string;
  allocations: Array<{ saleId: string; amountMinor: string }>;
};

export type SalesRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER";

export type SalesSession =
  { status: "hidden" } | { status: "ready"; role: SalesRole; csrfToken: string };
