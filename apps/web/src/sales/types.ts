export type CollectionState = "pending" | "partial" | "collected" | "voided";

export type ConfirmedSaleRow = {
  saleId: string;
  customerPartyId: string;
  sellerPartyId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  expectedCashDate?: string;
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

export type WithholdingKind = "iibb" | "ganancias" | "suss" | "iva" | "otra";

export type CollectionInput = {
  collectionId: string;
  idempotencyKey: string;
  customerPartyId: string;
  financialAccountId?: string;
  amountMinor: string;
  withholdingAmountMinor?: string;
  withholdingKind?: WithholdingKind;
  check?: {
    checkNumber: string;
    issuerBank: string;
    issueDate?: string;
    dueDate: string;
  };
  collectionDate: string;
  currency: string;
  note?: string;
  allocations: Array<{ saleId: string; amountMinor: string }>;
};

export type SalesRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export type SalesSession =
  | { status: "hidden" }
  | { status: "ready"; role: SalesRole; csrfToken: string; sellerPartyId?: string };

export type SaleProposalRow = {
  proposalId: string;
  status: "pending_review" | "accepted" | "corrected_and_accepted" | "rejected";
  currentVersion: number;
  confirmedSaleId: string | null;
  createdByUserId: string;
  customerPartyId: string;
  sellerPartyId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  expectedCashDate: string;
  currency: string;
  netAmountMinor: string;
};

export type ProposalInput = {
  proposalId: string;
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

export type ProposalCorrectionInput = ProposalInput & {
  expectedVersion: number;
};

export type ProposalResolutionInput = {
  proposalId: string;
  idempotencyKey: string;
  expectedVersion: number;
};
