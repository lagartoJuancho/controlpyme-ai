import { z } from "zod";

const positiveMinor = z.string().regex(/^[1-9]\d{0,18}$/);
const nonNegativeMinor = z.string().regex(/^(0|[1-9]\d{0,18})$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/);

const costType = z.enum(["fixed", "variable"]);
const monthValue = z.string().regex(/^(?:[1-9]|1[0-2])$/);
const yearValue = z.string().regex(/^\d{4}$/);

const expenseFields = {
  expenseId: z.uuid(),
  supplierPartyId: z.uuid(),
  description: z.string().trim().min(1).max(500),
  category: z.string().trim().min(1).max(80).optional(),
  expenseDate: day,
  dueDate: day,
  expectedPaymentDate: day,
  currency,
  /** Defaults to variable. Naming a recurring template requires fixed (checked in the domain). */
  costType: costType.optional(),
  recurringTemplateId: z.uuid().optional(),
  /** A partner paid the supplier out of pocket. The company owes that partner, not the supplier. */
  paidByPartnerPartyId: z.uuid().optional(),
};

export const expensesListQuerySchema = z.object({ costType: costType.optional() }).strict();

/**
 * A template is replaced as a whole on update: an omitted supplier or amount
 * is cleared, and an omitted active flag keeps the template active.
 */
export const recurringTemplateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    category: z.string().trim().min(1).max(80).optional(),
    defaultSupplierPartyId: z.uuid().optional(),
    expectedAmountMinor: z
      .string()
      .regex(/^(?:0|[1-9]\d{0,18})$/)
      .optional(),
    active: z.boolean().optional(),
  })
  .strict();

/** The client names the template id, so a retry with the same Idempotency-Key replays. */
export const recurringTemplateCreateBodySchema = recurringTemplateBodySchema
  .extend({ templateId: z.uuid() })
  .strict();

/** Year and month of the monthly view, both required. */
export const monthlyRecurringQuerySchema = z
  .object({ year: yearValue, month: monthValue })
  .strict();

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
  paymentState: z.enum(["pending", "partial", "paid", "paid_by_partner"]),
  payableId: z.uuid().nullable(),
  payableOpenAmountMinor: z.string(),
  cashMoved: z.literal(false),
  costType: costType,
  recurringTemplateId: z.uuid().nullable(),
  paidByPartnerId: z.uuid().nullable(),
  paidByPartnerName: z.string().nullable(),
});

export const confirmedExpensesSchema = z.array(confirmedExpenseSchema);

const recurringTemplateSchema = z.object({
  templateId: z.uuid(),
  name: z.string(),
  category: z.string().nullable(),
  defaultSupplierPartyId: z.uuid().nullable(),
  defaultSupplierName: z.string().nullable(),
  expectedAmountMinor: z.string().nullable(),
  active: z.boolean(),
});

export const recurringTemplatesSchema = z.array(recurringTemplateSchema);

export const recurringTemplateResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  template: recurringTemplateSchema,
});

const monthlyRecurringRowSchema = recurringTemplateSchema.extend({
  status: z.enum(["loaded", "missing"]),
  loadedAmountMinor: z.string(),
  expenses: z.array(
    z.object({
      expenseId: z.uuid(),
      expenseDate: z.string(),
      description: z.string(),
      totalAmountMinor: z.string(),
    }),
  ),
});

export const monthlyRecurringExpensesSchema = z.object({
  year: z.number().int(),
  month: z.number().int(),
  rows: z.array(monthlyRecurringRowSchema),
});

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
