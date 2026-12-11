import { z } from "zod";

const statusSchema = z.enum(["active", "inactive"]);

export const catalogPartySchema = z.object({
  partyId: z.uuid(),
  displayName: z.string().min(1),
  taxId: z.string().nullable(),
  status: statusSchema,
});

export const catalogSellerSchema = catalogPartySchema.extend({
  userId: z.uuid().nullable(),
});

export const catalogAccountSchema = z.object({
  accountId: z.uuid(),
  name: z.string().min(1),
  kind: z.enum(["bank", "cash", "canje"]),
  currency: z.string().regex(/^[A-Z]{3}$/),
  includedInCash: z.boolean(),
  movesCash: z.boolean(),
  status: statusSchema,
});

export const catalogBalanceSchema = z.object({
  accountId: z.uuid(),
  balanceMinor: z.string().regex(/^-?\d+$/),
});

export const consolidatedCashSchema = z.object({
  balanceMinor: z.string().regex(/^-?\d+$/),
});

export const catalogPartiesSchema = z.array(catalogPartySchema);
export const catalogSellersSchema = z.array(catalogSellerSchema);
export const catalogAccountsSchema = z.array(catalogAccountSchema);
export const catalogBalancesSchema = z.array(catalogBalanceSchema);

export const registerPartyBodySchema = z
  .object({
    partyId: z.uuid(),
    displayName: z.string().trim().min(1).max(200),
    taxId: z.string().trim().min(1).max(200).optional(),
    customer: z.boolean(),
    seller: z.boolean(),
    supplier: z.boolean().optional(),
    sellerUserId: z.uuid().optional(),
  })
  .strict()
  .refine((body) => body.customer || body.seller || body.supplier === true)
  .refine((body) => body.sellerUserId === undefined || body.seller);

export const openAccountBodySchema = z
  .object({
    accountId: z.uuid(),
    name: z.string().trim().min(1).max(200),
    kind: z.enum(["bank", "cash", "canje"]),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/),
    includedInCash: z.boolean(),
  })
  .strict();

const recordedPartySchema = z.object({
  partyId: z.uuid(),
  displayName: z.string().min(1),
  taxId: z.string().nullable(),
  customer: z.boolean(),
  seller: z.boolean(),
  supplier: z.boolean(),
  partner: z.boolean(),
  sellerUserId: z.uuid().nullable(),
});

export const registerPartnerBodySchema = z
  .object({
    partyId: z.uuid(),
    displayName: z.string().trim().min(1).max(160),
    taxId: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const companyProfileSchema = z.object({
  legalName: z.string().min(1),
  taxId: z.string().nullable(),
});

export const updateCompanyBodySchema = z
  .object({
    legalName: z.string().trim().min(1).max(200),
    taxId: z.string().trim().max(20).nullable(),
  })
  .strict();

export const updateCompanyResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  company: companyProfileSchema,
});

export const registerPartyResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  party: recordedPartySchema,
});

export const openAccountResponseSchema = z.object({
  replayed: z.boolean(),
  commandId: z.uuid(),
  account: catalogAccountSchema.omit({ status: true }),
});
