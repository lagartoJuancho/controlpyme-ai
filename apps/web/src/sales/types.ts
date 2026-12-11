export type CollectionState = "pending" | "partial" | "collected" | "voided";

/** The billing axis. It is independent of the collection axis. */
export type BillingStatus = "pending_invoice" | "invoiced" | "no_invoice";

export type InvoiceType = "A" | "B" | "C";

export type InvoiceInput = {
  invoiceType: InvoiceType;
  pointOfSale: number;
  invoiceNumber: number;
  cae?: string;
};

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
  billingStatus: BillingStatus;
  invoiceType: InvoiceType | null;
  invoicePointOfSale: number | null;
  invoiceNumber: number | null;
  invoiceCae: string | null;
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
  billingStatus?: BillingStatus;
  invoice?: InvoiceInput;
};

export type InvoiceRegistrationInput = {
  saleId: string;
  idempotencyKey: string;
  invoice: InvoiceInput;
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
