export type CommissionRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export type CommissionSession =
  { status: "hidden" } | { status: "ready"; role: CommissionRole; csrfToken: string };

export type SellerRate = {
  sellerPartyId: string;
  displayName: string;
  commissionPercent: string;
};

export type SaleCommission = {
  saleCommissionId: string;
  saleId: string;
  saleDate: string;
  description: string;
  sellerPartyId: string;
  sellerName: string;
  netAmountMinor: string;
  commissionPercent: string;
  accruedAmountMinor: string;
  paidAmountMinor: string;
  pendingAmountMinor: string;
};

export type CommissionOutcome = "ok" | "invalid" | "conflict" | "forbidden" | "error";

export type RateInput = {
  sellerPartyId: string;
  commissionPercent: string;
  idempotencyKey: string;
};

export type PaymentInput = {
  paymentId: string;
  saleCommissionId: string;
  financialAccountId: string;
  amountMinor: string;
  paymentDate: string;
  currency: "ARS";
  idempotencyKey: string;
};
