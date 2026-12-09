import { z } from "zod";

const minor = z.string().regex(/^[1-9]\d{0,18}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/);

export const confirmSaleBodySchema = z
  .object({
    saleId: z.uuid(),
    customerPartyId: z.uuid(),
    sellerPartyId: z.uuid(),
    description: z.string().trim().min(1).max(500),
    saleDate: day,
    dueDate: day,
    expectedCashDate: day,
    currency,
    netAmountMinor: minor,
  })
  .strict();

export const recordCollectionBodySchema = z
  .object({
    collectionId: z.uuid(),
    customerPartyId: z.uuid(),
    financialAccountId: z.uuid(),
    amountMinor: minor,
    collectionDate: day,
    currency,
    note: z.string().trim().min(1).max(200).optional(),
    allocations: z
      .array(
        z
          .object({
            saleId: z.uuid(),
            amountMinor: minor,
          })
          .strict(),
      )
      .max(20),
  })
  .strict();

const confirmedSaleSchema = z.object({
  saleId: z.uuid(),
  customerPartyId: z.uuid(),
  sellerPartyId: z.uuid(),
  description: z.string(),
  saleDate: z.string(),
  dueDate: z.string(),
  expectedCashDate: z.string(),
  currency: z.string(),
  netAmountMinor: z.string(),
  vatAmountMinor: z.string(),
  totalAmountMinor: z.string(),
  salesVatRate: z.literal("0.21"),
  commissionRateSnapshot: z.null(),
  invoicingState: z.literal("not_invoiced"),
  collectionState: z.enum(["pending", "partial", "collected"]),
  receivableId: z.uuid(),
  receivableOpenAmountMinor: z.string(),
  cashMoved: z.literal(false),
  commissionGenerated: z.literal(false),
});

export const confirmedSalesSchema = z.array(confirmedSaleSchema);

export const confirmSaleResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  sale: confirmedSaleSchema,
});

const recordedCollectionSchema = z.object({
  collectionId: z.uuid(),
  customerPartyId: z.uuid(),
  financialAccountId: z.uuid(),
  accountKind: z.enum(["bank", "cash", "canje"]),
  currency: z.string(),
  amountMinor: z.string(),
  allocatedAmountMinor: z.string(),
  unallocatedAmountMinor: z.string(),
  collectionDate: z.string(),
  note: z.string().nullable(),
  cashMoved: z.boolean(),
  cashMovementId: z.uuid().nullable(),
  commissionGenerated: z.literal(false),
  allocations: z.array(
    z.object({
      saleId: z.uuid(),
      amountMinor: z.string(),
      receivableOpenAmountMinor: z.string(),
      collectionState: z.enum(["pending", "partial", "collected"]),
    }),
  ),
});

export const recordCollectionResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  collection: recordedCollectionSchema,
});
