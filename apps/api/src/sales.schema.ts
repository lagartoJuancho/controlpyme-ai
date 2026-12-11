import { z } from "zod";

const minor = z.string().regex(/^[1-9]\d{0,18}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/);

export const BILLING_STATUS_VALUES = ["pending_invoice", "invoiced", "no_invoice"] as const;
export const COLLECTION_STATUS_VALUES = ["pending", "partial", "collected", "voided"] as const;
const billingStatus = z.enum(BILLING_STATUS_VALUES);
const invoiceType = z.enum(["A", "B", "C"]);

/** Fiscal reference of the invoice that documents a sale. The CAE is optional. */
export const invoiceReferenceSchema = z
  .object({
    invoiceType,
    pointOfSale: z.number().int().min(1).max(99999),
    invoiceNumber: z.number().int().min(1).max(99999999),
    cae: z
      .string()
      .regex(/^\d{14}$/)
      .optional(),
  })
  .strict();

const saleDraftSchema = z.object({
  customerPartyId: z.uuid(),
  sellerPartyId: z.uuid(),
  description: z.string().trim().min(1).max(500),
  saleDate: day,
  dueDate: day,
  expectedCashDate: day,
  currency,
  netAmountMinor: minor,
});

/** A new sale names its billing status. Without it the sale waits for its invoice. */
export const confirmSaleBodySchema = saleDraftSchema
  .extend({
    saleId: z.uuid(),
    billingStatus: billingStatus.optional(),
    invoice: invoiceReferenceSchema.optional(),
  })
  .strict();

/** A correction keeps the billing status and invoice the sale already has. */
export const correctSaleBodySchema = saleDraftSchema.strict();

export const registerInvoiceBodySchema = invoiceReferenceSchema;

const withholdingKind = z.enum(["iibb", "ganancias", "suss", "iva", "otra"]);
const nonNegativeMinor = z.string().regex(/^(?:0|[1-9]\d{0,18})$/);

export const recordCollectionBodySchema = z
  .object({
    collectionId: z.uuid(),
    customerPartyId: z.uuid(),
    financialAccountId: z.uuid().optional(),
    amountMinor: minor,
    withholdingAmountMinor: nonNegativeMinor.optional(),
    withholdingKind: withholdingKind.optional(),
    check: z
      .object({
        checkNumber: z.string().trim().min(1).max(40),
        issuerBank: z.string().trim().min(1).max(120),
        issueDate: day.optional(),
        dueDate: day,
      })
      .strict()
      .optional(),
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
  .strict()
  .superRefine((value, context) => {
    const withholding = value.withholdingAmountMinor ?? "0";
    if (withholding === "0" && value.withholdingKind !== undefined) {
      context.addIssue({ code: "custom", path: ["withholdingKind"], message: "empty" });
    }
    if (withholding !== "0" && value.withholdingKind === undefined) {
      context.addIssue({ code: "custom", path: ["withholdingKind"], message: "required" });
    }
    if (value.check === undefined && value.financialAccountId === undefined) {
      context.addIssue({ code: "custom", path: ["financialAccountId"], message: "required" });
    }
    if (value.check !== undefined && value.financialAccountId !== undefined) {
      context.addIssue({ code: "custom", path: ["financialAccountId"], message: "absent" });
    }
  });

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
  commissionRateSnapshot: z.string().nullable(),
  commissionAmountMinor: z.string().regex(/^\d+$/),
  billingStatus: billingStatus,
  invoiceType: invoiceType.nullable(),
  invoicePointOfSale: z.number().int().nullable(),
  invoiceNumber: z.number().int().nullable(),
  invoiceCae: z.string().nullable(),
  collectionState: z.enum(COLLECTION_STATUS_VALUES),
  receivableId: z.uuid(),
  receivableOpenAmountMinor: z.string(),
  cashMoved: z.literal(false),
  commissionGenerated: z.boolean(),
});

export const confirmedSalesSchema = z.array(confirmedSaleSchema);

export const confirmSaleResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  sale: confirmedSaleSchema,
});

const saleSnapshotSchema = z.object({
  customerPartyId: z.uuid(),
  sellerPartyId: z.uuid(),
  description: z.string(),
  saleDate: z.string(),
  dueDate: z.string(),
  expectedCashDate: z.string(),
  netAmountMinor: z.string(),
  vatAmountMinor: z.string(),
  totalAmountMinor: z.string(),
  receivableOpenAmountMinor: z.string(),
  commissionAmountMinor: z.string(),
  status: z.enum(["confirmed", "voided"]),
});

export const saleChangeResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  sale: confirmedSaleSchema,
  before: saleSnapshotSchema,
  after: saleSnapshotSchema,
});

export const voidSaleBodySchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const salesPeriodQuerySchema = z
  .object({
    year: z
      .string()
      .regex(/^\d{4}$/)
      .optional(),
    month: z
      .string()
      .regex(/^(?:[1-9]|1[0-2])$/)
      .optional(),
  })
  .strict()
  .refine((value) => value.month === undefined || value.year !== undefined);

/** The sales list filters by period and by the two independent axes. */
export const salesListQuerySchema = z
  .object({
    year: z
      .string()
      .regex(/^\d{4}$/)
      .optional(),
    month: z
      .string()
      .regex(/^(?:[1-9]|1[0-2])$/)
      .optional(),
    billingStatus: billingStatus.optional(),
    collectionStatus: z.enum(COLLECTION_STATUS_VALUES).optional(),
  })
  .strict()
  .refine((value) => value.month === undefined || value.year !== undefined);

export const saleInvoiceResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  sale: confirmedSaleSchema,
});

const recordedCollectionSchema = z.object({
  collectionId: z.uuid(),
  customerPartyId: z.uuid(),
  financialAccountId: z.uuid().nullable(),
  accountKind: z.enum(["bank", "cash", "canje", "check"]),
  instrument: z.enum(["account", "check"]),
  currency: z.string(),
  amountMinor: z.string(),
  withholdingAmountMinor: z.string().regex(/^\d+$/),
  withholdingKind: withholdingKind.nullable(),
  allocatedAmountMinor: z.string(),
  unallocatedAmountMinor: z.string(),
  collectionDate: z.string(),
  note: z.string().nullable(),
  cashMoved: z.boolean(),
  cashMovementId: z.uuid().nullable(),
  checkId: z.uuid().nullable(),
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

const proposalDraftSchema = z
  .object({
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

export const submitSaleProposalBodySchema = proposalDraftSchema
  .extend({ proposalId: z.uuid() })
  .strict();

export const saleProposalVersionBodySchema = proposalDraftSchema
  .extend({ expectedVersion: z.number().int().positive() })
  .strict();

export const saleProposalResolutionBodySchema = z
  .object({ expectedVersion: z.number().int().positive() })
  .strict();

const saleProposalSchema = proposalDraftSchema.extend({
  proposalId: z.uuid(),
  status: z.enum(["pending_review", "accepted", "corrected_and_accepted", "rejected"]),
  currentVersion: z.number().int().positive(),
  confirmedSaleId: z.uuid().nullable(),
  createdByUserId: z.uuid(),
});

export const saleProposalsSchema = z.array(saleProposalSchema);

export const saleProposalResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  proposal: saleProposalSchema,
});

const listedCollectionSchema = z.object({
  collectionId: z.uuid(),
  collectionDate: z.string(),
  instrument: z.enum(["cash", "transfer", "check", "canje"]),
  customerPartyId: z.uuid(),
  customerName: z.string(),
  financialAccountId: z.uuid().nullable(),
  accountName: z.string().nullable(),
  amountMinor: z.string(),
  withholdingAmountMinor: z.string(),
  withholdingKind: z.string().nullable(),
  appliedAmountMinor: z.string(),
  saleLabel: z.string(),
});

export const listedCollectionsSchema = z.array(listedCollectionSchema);

export const confirmedSaleProposalResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  proposal: saleProposalSchema,
  sale: confirmedSaleSchema,
});
