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
