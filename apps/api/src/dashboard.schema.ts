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
