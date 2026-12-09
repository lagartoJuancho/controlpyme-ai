import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const withholdingKind = z.enum(["iibb", "ganancias", "suss", "iva", "otra"]);
const status = z.enum(["in_portfolio", "deposited", "cleared", "bounced"]);

export const checksQuerySchema = z
  .object({
    status: status.optional(),
  })
  .strict();

const listedCheckSchema = z.object({
  checkId: z.uuid(),
  collectionId: z.uuid(),
  customerPartyId: z.uuid(),
  customerName: z.string(),
  sellerName: z.string(),
  saleLabel: z.string(),
  checkNumber: z.string(),
  issuerBank: z.string(),
  issueDate: z.string().nullable(),
  dueDate: z.string(),
  currency: z.string(),
  amountMinor: z.string().regex(/^\d+$/),
  withholdingAmountMinor: z.string().regex(/^\d+$/),
  withholdingKind: withholdingKind.nullable(),
  receivableAppliedAmountMinor: z.string().regex(/^\d+$/),
  status,
  collectionDate: z.string(),
  depositDate: z.string().nullable(),
  clearDate: z.string().nullable(),
  bounceDate: z.string().nullable(),
  clearedFinancialAccountId: z.uuid().nullable(),
});

export const receivedChecksSchema = z.array(listedCheckSchema);

export const depositCheckBodySchema = z
  .object({
    depositDate: day,
  })
  .strict();

export const depositCheckResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  check: z.object({
    checkId: z.uuid(),
    status: z.literal("deposited"),
    depositDate: z.string(),
    cashMoved: z.literal(false),
  }),
});

export const clearCheckBodySchema = z
  .object({
    financialAccountId: z.uuid(),
    clearDate: day,
  })
  .strict();

export const clearCheckResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  check: z.object({
    checkId: z.uuid(),
    status: z.literal("cleared"),
    financialAccountId: z.uuid(),
    clearDate: z.string(),
    amountMinor: z.string().regex(/^\d+$/),
    cashMovementId: z.uuid(),
    cashMoved: z.literal(true),
  }),
});

export const bounceCheckBodySchema = z
  .object({
    bounceDate: day,
  })
  .strict();

export const bounceCheckResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  check: z.object({
    checkId: z.uuid(),
    status: z.literal("bounced"),
    bounceDate: z.string(),
    reversedAmountMinor: z.string().regex(/^\d+$/),
    cashMoved: z.literal(false),
  }),
});
