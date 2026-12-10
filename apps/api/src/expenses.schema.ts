import { z } from "zod";

const positiveMinor = z.string().regex(/^[1-9]\d{0,18}$/);
const nonNegativeMinor = z.string().regex(/^(0|[1-9]\d{0,18})$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/);

const expenseFields = {
  expenseId: z.uuid(),
  supplierPartyId: z.uuid(),
  description: z.string().trim().min(1).max(500),
  category: z.string().trim().min(1).max(80).optional(),
  expenseDate: day,
  dueDate: day,
  expectedPaymentDate: day,
  currency,
};

export const confirmExpenseBodySchema = z.discriminatedUnion("invoiceKind", [
  z
    .object({
      ...expenseFields,
      invoiceKind: z.literal("A"),
      netAmountMinor: positiveMinor,
      vatAmountMinor: nonNegativeMinor,
    })
    .strict(),
  z
    .object({
      ...expenseFields,
      invoiceKind: z.literal("C"),
      totalAmountMinor: positiveMinor,
    })
    .strict(),
]);

export const recordPaymentBodySchema = z
  .object({
    paymentId: z.uuid(),
    supplierPartyId: z.uuid(),
    financialAccountId: z.uuid(),
    amountMinor: positiveMinor,
    paymentDate: day,
    currency,
    note: z.string().trim().min(1).max(200).optional(),
    allocations: z
      .array(
        z
          .object({
            expenseId: z.uuid(),
            amountMinor: positiveMinor,
          })
          .strict(),
      )
      .max(20),
  })
  .strict();

const confirmedExpenseSchema = z.object({
  expenseId: z.uuid(),
  supplierPartyId: z.uuid(),
  description: z.string(),
  category: z.string().nullable(),
  expenseDate: z.string(),
  dueDate: z.string(),
  expectedPaymentDate: z.string(),
  currency: z.string(),
  invoiceKind: z.enum(["A", "C"]),
  vatComputable: z.boolean(),
  netAmountMinor: z.string(),
  vatAmountMinor: z.string(),
  totalAmountMinor: z.string(),
  economicAmountMinor: z.string(),
  paymentState: z.enum(["pending", "partial", "paid"]),
  payableId: z.uuid(),
  payableOpenAmountMinor: z.string(),
  cashMoved: z.literal(false),
});

export const confirmedExpensesSchema = z.array(confirmedExpenseSchema);

const listedExpensePaymentSchema = z.object({
  paymentId: z.uuid(),
  paymentDate: z.string(),
  supplierPartyId: z.uuid(),
  supplierName: z.string(),
  financialAccountId: z.uuid(),
  accountName: z.string(),
  amountMinor: z.string(),
  expenseLabel: z.string(),
});

export const listedExpensePaymentsSchema = z.array(listedExpensePaymentSchema);

export const confirmExpenseResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  expense: confirmedExpenseSchema,
});

export const recordPaymentResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  payment: z.object({
    paymentId: z.uuid(),
    supplierPartyId: z.uuid(),
    financialAccountId: z.uuid(),
    accountKind: z.enum(["bank", "cash"]),
    currency: z.string(),
    amountMinor: z.string(),
    allocatedAmountMinor: z.string(),
    unallocatedAmountMinor: z.string(),
    paymentDate: z.string(),
    note: z.string().nullable(),
    cashMoved: z.literal(true),
    cashMovementId: z.uuid(),
    allocations: z.array(
      z.object({
        expenseId: z.uuid(),
        amountMinor: z.string(),
        payableOpenAmountMinor: z.string(),
        paymentState: z.enum(["pending", "partial", "paid"]),
      }),
    ),
  }),
});
