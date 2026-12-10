import { z } from "zod";

const percent = z.string().regex(/^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/);
const minor = z.string().regex(/^\d+$/);
const positiveMinor = z.string().regex(/^[1-9]\d*$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const sellerRateSchema = z
  .object({
    sellerPartyId: z.uuid(),
    displayName: z.string(),
    commissionPercent: percent,
  })
  .strict();

export const sellerRatesSchema = z.array(sellerRateSchema);

export const setSellerRateBodySchema = z
  .object({
    sellerPartyId: z.uuid(),
    commissionPercent: percent,
  })
  .strict();

export const setSellerRateResponseSchema = z
  .object({
    replayed: z.boolean(),
    commandId: z.uuid(),
    seller: sellerRateSchema,
  })
  .strict();

export const saleCommissionSchema = z
  .object({
    saleCommissionId: z.uuid(),
    saleId: z.uuid(),
    saleDate: day,
    description: z.string(),
    sellerPartyId: z.uuid(),
    sellerName: z.string(),
    netAmountMinor: minor,
    commissionPercent: percent,
    accruedAmountMinor: positiveMinor,
    paidAmountMinor: minor,
    pendingAmountMinor: minor,
  })
  .strict();

export const saleCommissionsSchema = z.array(saleCommissionSchema);

const listedCommissionPaymentSchema = z
  .object({
    paymentId: z.uuid(),
    paymentDate: z.string(),
    sellerPartyId: z.uuid(),
    sellerName: z.string(),
    financialAccountId: z.uuid(),
    accountName: z.string(),
    amountMinor: z.string(),
    saleLabel: z.string(),
  })
  .strict();

export const listedCommissionPaymentsSchema = z.array(listedCommissionPaymentSchema);

export const recordCommissionPaymentBodySchema = z
  .object({
    paymentId: z.uuid(),
    saleCommissionId: z.uuid(),
    financialAccountId: z.uuid(),
    amountMinor: positiveMinor,
    paymentDate: day,
    currency: z.literal("ARS"),
  })
  .strict();

export const recordCommissionPaymentResponseSchema = z
  .object({
    replayed: z.boolean(),
    commandId: z.uuid(),
    payment: z
      .object({
        paymentId: z.uuid(),
        saleCommissionId: z.uuid(),
        sellerPartyId: z.uuid(),
        financialAccountId: z.uuid(),
        accountKind: z.enum(["bank", "cash"]),
        currency: z.literal("ARS"),
        amountMinor: positiveMinor,
        paymentDate: day,
        accruedAmountMinor: positiveMinor,
        paidAmountMinor: minor,
        pendingAmountMinor: minor,
        cashMoved: z.literal(true),
        cashMovementId: z.uuid(),
        expenseGenerated: z.literal(false),
        vatCreditGenerated: z.literal(false),
      })
      .strict(),
  })
  .strict();
