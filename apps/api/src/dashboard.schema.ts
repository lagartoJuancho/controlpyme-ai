import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const minor = z.string().regex(/^\d+$/);
const signedMinor = z.string().regex(/^-?\d+$/);

function realDay(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const dayOfMonth = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === dayOfMonth
  );
}

const salesSchema = z
  .object({
    netAmountMinor: minor,
    vatAmountMinor: minor,
    totalAmountMinor: minor,
    invoiced: z.literal(false),
  })
  .strict();

const shared = {
  currency: z.literal("ARS"),
  from: day.refine(realDay),
  to: day.refine(realDay),
  sales: salesSchema,
  collectedAmountMinor: minor,
  receivableOpenAmountMinor: signedMinor,
  commissions: z
    .object({
      accruedAmountMinor: minor,
      paidAmountMinor: minor,
      pendingAmountMinor: minor,
    })
    .strict(),
  checksInPortfolioAmountMinor: minor,
  withholdingsAmountMinor: minor,
};

export const dashboardQuerySchema = z
  .object({
    from: day.refine(realDay),
    to: day.refine(realDay),
  })
  .strict()
  .refine((value) => value.from <= value.to);

const cashAccountSchema = z
  .object({
    accountId: z.uuid(),
    name: z.string().trim().min(1).max(200),
    kind: z.enum(["bank", "cash"]),
    includedInCash: z.boolean(),
    balanceMinor: signedMinor,
  })
  .strict();

export const dashboardResponseSchema = z.discriminatedUnion("scope", [
  z
    .object({
      scope: z.literal("seller"),
      ...shared,
    })
    .strict(),
  z
    .object({
      scope: z.literal("workspace"),
      ...shared,
      economicExpenseAmountMinor: minor,
      paidAmountMinor: minor,
      payableOpenAmountMinor: signedMinor,
      cashAccounts: z.array(cashAccountSchema),
      cashIncludedAmountMinor: signedMinor,
      estimatedVat: z
        .object({
          basis: z.literal("uninvoiced_sales"),
          debitAmountMinor: minor,
          creditAmountMinor: minor,
          netAmountMinor: signedMinor,
        })
        .strict(),
      partnerWithdrawalsAmountMinor: minor,
      partnerWithdrawalsUsdAmountMinor: minor,
      partnerWithdrawalsMissingQuoteCount: z.number().int().nonnegative(),
      pendingReviewCount: z.number().int().nonnegative(),
      pendingProposalCount: z.number().int().nonnegative(),
    })
    .strict(),
]);

const monthNumber = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,4}$/)
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

export const monthEndQuerySchema = z
  .object({
    year: monthNumber(2000, 2999),
    month: monthNumber(1, 12),
  })
  .strict();

export const monthEndResponseSchema = z
  .object({
    currency: z.literal("ARS"),
    year: z.number().int(),
    month: z.number().int().min(1).max(12),
    from: day.refine(realDay),
    to: day.refine(realDay),
    cutoff: day.refine(realDay),
    profitability: z
      .object({
        basis: z.literal("net"),
        sales: z
          .object({
            invoicedAmountMinor: minor,
            pendingInvoiceAmountMinor: minor,
            noInvoiceAmountMinor: minor,
            totalAmountMinor: minor,
          })
          .strict(),
        fixedExpensesAmountMinor: minor,
        variableExpensesAmountMinor: minor,
        partnerPaidExpensesAmountMinor: minor,
        commissionsAmountMinor: minor,
        netProfitAmountMinor: signedMinor,
      })
      .strict(),
    missingFixedExpenses: z
      .object({
        count: z.number().int().nonnegative(),
        expectedAmountMinor: minor,
        withoutAmountCount: z.number().int().nonnegative(),
        items: z.array(
          z
            .object({
              templateId: z.uuid(),
              name: z.string().trim().min(1),
              expectedAmountMinor: minor.nullable(),
            })
            .strict(),
        ),
      })
      .strict(),
    availableForWithdrawals: z
      .object({
        liquidCashAmountMinor: signedMinor,
        partnerDebtAmountMinor: minor,
        pendingFixedExpensesAmountMinor: minor,
        pendingFixedWithoutAmountCount: z.number().int().nonnegative(),
        estimatedVat: z
          .object({
            basis: z.literal("invoiced_sales"),
            debitAmountMinor: minor,
            creditAmountMinor: minor,
            netAmountMinor: signedMinor,
            payableAmountMinor: minor,
          })
          .strict(),
        pendingCommissionsAmountMinor: minor,
        availableAmountMinor: signedMinor,
      })
      .strict(),
    checksReceivable: z
      .object({
        amountMinor: minor,
        count: z.number().int().nonnegative(),
      })
      .strict(),
  })
  .strict();
