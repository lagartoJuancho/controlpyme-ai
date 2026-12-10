export type PaymentState = "pending" | "partial" | "paid";

export type ExpenseRow = {
  expenseId: string;
  supplierPartyId: string;
  description: string;
  category: string | null;
  expenseDate: string;
  currency: string;
  invoiceKind: "A" | "C";
  vatComputable: boolean;
  netAmountMinor: string;
  vatAmountMinor: string;
  totalAmountMinor: string;
  economicAmountMinor: string;
  paymentState: PaymentState;
  payableOpenAmountMinor: string;
};

export type ExpenseInput = {
  expenseId: string;
  idempotencyKey: string;
  supplierPartyId: string;
  description: string;
  category?: string;
  expenseDate: string;
  dueDate: string;
  expectedPaymentDate: string;
  currency: string;
  invoiceKind: "A" | "C";
  netAmountMinor?: string;
  vatAmountMinor?: string;
  totalAmountMinor?: string;
};

export type PaymentInput = {
  paymentId: string;
  idempotencyKey: string;
  supplierPartyId: string;
  financialAccountId: string;
  amountMinor: string;
  paymentDate: string;
  currency: string;
  note?: string;
  allocations: Array<{ expenseId: string; amountMinor: string }>;
};

export type ExpenseRole = "ADMIN" | "OPERATOR" | "OWNER" | "SELLER" | "ACCOUNTANT";

export type ExpenseSession =
  { status: "hidden" } | { status: "ready"; role: ExpenseRole; csrfToken: string };
