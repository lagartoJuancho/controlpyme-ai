export type CheckStatus = "in_portfolio" | "deposited" | "cleared" | "bounced";

export type WithholdingKind = "iibb" | "ganancias" | "suss" | "iva" | "otra" | null;

export type ReceivedCheckRow = {
  checkId: string;
  collectionId: string;
  customerName: string;
  sellerName: string;
  saleLabel: string;
  checkNumber: string;
  issuerBank: string;
  dueDate: string;
  amountMinor: string;
  withholdingAmountMinor: string;
  withholdingKind: WithholdingKind;
  receivableAppliedAmountMinor: string;
  status: CheckStatus;
  clearedFinancialAccountId: string | null;
};

export type CheckRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export type CheckSession =
  { status: "hidden" } | { status: "ready"; role: CheckRole; csrfToken: string };

export type CheckOutcome = "ok" | "unauthorized" | "forbidden" | "conflict" | "invalid" | "error";

export type DepositInput = {
  checkId: string;
  idempotencyKey: string;
  depositDate: string;
};

export type ClearInput = {
  checkId: string;
  idempotencyKey: string;
  financialAccountId: string;
  clearDate: string;
};

export type BounceInput = {
  checkId: string;
  idempotencyKey: string;
  bounceDate: string;
};
