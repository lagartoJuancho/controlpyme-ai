/** paid_by_partner: a partner paid the supplier; the company owes that partner. */
export type PaymentState = "pending" | "partial" | "paid" | "paid_by_partner";

/** Fixed costs repeat every month. Variable ones do not. */
export type CostType = "fixed" | "variable";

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
  costType: CostType;
  recurringTemplateId: string | null;
  paidByPartnerId: string | null;
  paidByPartnerName: string | null;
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
  costType: CostType;
  recurringTemplateId?: string;
  paidByPartnerPartyId?: string;
};

/** A fixed expense the company expects every month. It is a forecast, not a payable. */
export type RecurringTemplate = {
  templateId: string;
  name: string;
  category: string | null;
  defaultSupplierPartyId: string | null;
  defaultSupplierName: string | null;
  expectedAmountMinor: string | null;
  active: boolean;
};

export type RecurringTemplateInput = {
  templateId: string;
  idempotencyKey: string;
  name: string;
  category?: string;
  defaultSupplierPartyId?: string;
  expectedAmountMinor?: string;
  active: boolean;
};

export type MonthlyRecurringRow = RecurringTemplate & {
  status: "loaded" | "missing";
  loadedAmountMinor: string;
  expenses: Array<{
    expenseId: string;
    expenseDate: string;
    description: string;
    totalAmountMinor: string;
  }>;
};

export type MonthlyRecurring = {
  year: number;
  month: number;
  rows: MonthlyRecurringRow[];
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
