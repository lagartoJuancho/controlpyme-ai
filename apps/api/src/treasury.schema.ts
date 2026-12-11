import { z } from "zod";

const positiveMinor = z.string().regex(/^[1-9]\d{0,18}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/);
const note = z.string().trim().min(1).max(200);

export const recordOpeningBodySchema = z
  .object({
    openingBalanceId: z.uuid(),
    financialAccountId: z.uuid(),
    amountMinor: positiveMinor,
    balanceDate: day,
    currency,
    provenance: note,
  })
  .strict();

export const recordWithdrawalBodySchema = z
  .object({
    withdrawalId: z.uuid(),
    partnerPartyId: z.uuid(),
    financialAccountId: z.uuid(),
    amountMinor: positiveMinor,
    withdrawalDate: day,
    currency,
    reference: note.optional(),
    blueRateArsPerUsd: z
      .string()
      .regex(/^(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)$/)
      .optional(),
  })
  .strict();

/**
 * Reimbursement of an expense a partner paid. ARS only: the debt and the cash
 * movement are in ARS. The amount must not exceed the outstanding balance.
 */
export const recordReimbursementBodySchema = z
  .object({
    reimbursementId: z.uuid(),
    partnerPartyId: z.uuid(),
    financialAccountId: z.uuid(),
    amountMinor: positiveMinor,
    reimbursedOn: day,
    currency: z.literal("ARS"),
    note: note.optional(),
  })
  .strict();

export const recordTransferBodySchema = z
  .object({
    transferId: z.uuid(),
    sourceAccountId: z.uuid(),
    destinationAccountId: z.uuid(),
    amountMinor: positiveMinor,
    transferDate: day,
    currency,
    reference: note.optional(),
  })
  .strict()
  .refine((body) => body.sourceAccountId !== body.destinationAccountId);

const openingSchema = z.object({
  openingBalanceId: z.uuid(),
  financialAccountId: z.uuid(),
  amountMinor: z.string(),
  currency: z.string(),
  balanceDate: z.string(),
  provenance: z.string(),
  countedAsPeriodIncome: z.literal(false),
});

const withdrawalSchema = z.object({
  withdrawalId: z.uuid(),
  partnerPartyId: z.uuid(),
  financialAccountId: z.uuid(),
  amountMinor: z.string(),
  currency: z.string(),
  withdrawalDate: z.string(),
  reference: z.string().nullable(),
  blueRateArsPerUsd: z.string().nullable(),
  usdAmountMinor: z.string().regex(/^\d+$/).nullable(),
  cashMoved: z.literal(true),
  expenseGenerated: z.literal(false),
  payableCreated: z.literal(false),
});

const reimbursementSchema = z.object({
  reimbursementId: z.uuid(),
  partnerPartyId: z.uuid(),
  partnerName: z.string(),
  financialAccountId: z.uuid(),
  accountName: z.string(),
  amountMinor: z.string(),
  currency: z.string(),
  reimbursedOn: z.string(),
  note: z.string().nullable(),
});

const recordedReimbursementSchema = z.object({
  reimbursementId: z.uuid(),
  partnerPartyId: z.uuid(),
  financialAccountId: z.uuid(),
  amountMinor: z.string(),
  currency: z.string(),
  reimbursedOn: z.string(),
  note: z.string().nullable(),
  outstandingAfterMinor: z.string(),
  cashMovementId: z.uuid(),
  cashMoved: z.literal(true),
  expenseGenerated: z.literal(false),
  payableCreated: z.literal(false),
});

export const reimbursementsSchema = z.array(reimbursementSchema);

export const reimbursementResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  reimbursement: recordedReimbursementSchema,
});

export const partnerDebtsSchema = z.object({
  partners: z.array(
    z.object({
      partnerPartyId: z.uuid(),
      partnerName: z.string(),
      advancedMinor: z.string(),
      reimbursedMinor: z.string(),
      outstandingMinor: z.string(),
    }),
  ),
  totalOutstandingMinor: z.string(),
});

const transferSchema = z.object({
  transferId: z.uuid(),
  sourceAccountId: z.uuid(),
  destinationAccountId: z.uuid(),
  amountMinor: z.string(),
  currency: z.string(),
  transferDate: z.string(),
  reference: z.string().nullable(),
  consolidatedUnchanged: z.boolean(),
  expenseGenerated: z.literal(false),
});

export const openingsSchema = z.array(openingSchema);
export const withdrawalsSchema = z.array(withdrawalSchema);
export const transfersSchema = z.array(transferSchema);

export const openingResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  opening: openingSchema.extend({ cashMovementId: z.uuid() }),
});

export const withdrawalResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  withdrawal: withdrawalSchema.extend({ cashMovementId: z.uuid() }),
});

export const transferResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  transfer: transferSchema.extend({
    sourceMovementId: z.uuid(),
    destinationMovementId: z.uuid(),
  }),
});

export const partnersSchema = z.array(
  z.object({
    partyId: z.uuid(),
    displayName: z.string(),
    taxId: z.string().nullable(),
    status: z.enum(["active", "inactive"]),
  }),
);

const cashbookMovementSchema = z
  .object({
    movementId: z.uuid(),
    movementDate: z.string(),
    kind: z.enum([
      "opening",
      "collection",
      "check_clearance",
      "expense_payment",
      "commission_payment",
      "transfer",
      "partner_withdrawal",
      "partner_reimbursement",
    ]),
    description: z.string(),
    counterparty: z.string(),
    accountId: z.uuid(),
    accountName: z.string(),
    direction: z.enum(["in", "out"]),
    amountMinor: z.string(),
    balanceMinor: z.string(),
  })
  .strict();

export const cashbookSchema = z.array(cashbookMovementSchema);

export const cashbookQuerySchema = z
  .object({
    accountId: z.uuid().optional(),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict();
