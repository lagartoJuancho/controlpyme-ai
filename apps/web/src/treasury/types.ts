export type TreasuryRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export type TreasurySession =
  { status: "hidden" } | { status: "ready"; role: TreasuryRole; csrfToken: string };

export type OpeningRow = {
  openingBalanceId: string;
  financialAccountId: string;
  amountMinor: string;
  currency: string;
  balanceDate: string;
  provenance: string;
  countedAsPeriodIncome: false;
};

export type WithdrawalRow = {
  withdrawalId: string;
  partnerPartyId: string;
  financialAccountId: string;
  amountMinor: string;
  currency: string;
  withdrawalDate: string;
  reference: string | null;
  blueRateArsPerUsd: string | null;
  usdAmountMinor: string | null;
};

/** Debt to one partner for expenses that partner paid out of pocket. ARS minor units. */
export type PartnerDebtRow = {
  partnerPartyId: string;
  partnerName: string;
  advancedMinor: string;
  reimbursedMinor: string;
  outstandingMinor: string;
};

export type ReimbursementRow = {
  reimbursementId: string;
  partnerPartyId: string;
  partnerName: string;
  financialAccountId: string;
  accountName: string;
  amountMinor: string;
  currency: string;
  reimbursedOn: string;
  note: string | null;
};

export type TransferRow = {
  transferId: string;
  sourceAccountId: string;
  destinationAccountId: string;
  amountMinor: string;
  currency: string;
  transferDate: string;
  reference: string | null;
  consolidatedUnchanged: boolean;
};

export type OpeningInput = {
  openingBalanceId: string;
  idempotencyKey: string;
  financialAccountId: string;
  amountMinor: string;
  balanceDate: string;
  currency: string;
  provenance: string;
};

export type WithdrawalInput = {
  withdrawalId: string;
  idempotencyKey: string;
  partnerPartyId: string;
  financialAccountId: string;
  amountMinor: string;
  withdrawalDate: string;
  currency: string;
  reference?: string;
  blueRateArsPerUsd?: string;
};

export type ReimbursementInput = {
  reimbursementId: string;
  idempotencyKey: string;
  partnerPartyId: string;
  financialAccountId: string;
  amountMinor: string;
  reimbursedOn: string;
  currency: "ARS";
  note?: string;
};

export type TransferInput = {
  transferId: string;
  idempotencyKey: string;
  sourceAccountId: string;
  destinationAccountId: string;
  amountMinor: string;
  transferDate: string;
  currency: string;
  reference?: string;
};
