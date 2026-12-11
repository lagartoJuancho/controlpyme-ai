/**
 * Master-data commands for the minimal EP-14-008 slice.
 * Each command is one TenantDbContext transaction via executeCommand.
 * Sales, collections and invoices are not created here. The company row stores
 * the documented fiscal profile those later commands must read.
 */
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { formatCuit, normalizeCuit } from "./document-extraction.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const DOCUMENTED_SALES_VAT_RATE = "0.21";

export class MasterDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MasterDataError";
  }
}

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export type CompanyRegistration = CommandIdentity & {
  readonly legalName: string;
};

export type CompanyProfileUpdate = CommandIdentity & {
  readonly legalName: string;
  readonly taxId: string | null;
};

export type CompanyProfile = {
  readonly workspaceId: string;
  readonly legalName: string;
  readonly taxId: string | null;
  readonly legalForm: "srl";
  readonly taxCondition: "responsable_inscripto";
  readonly salesVatRate: typeof DOCUMENTED_SALES_VAT_RATE;
  readonly issuesInvoiceA: true;
  readonly issuesInvoiceB: true;
  readonly receivesInvoiceType: "C";
  readonly supplierVatComputable: false;
};

export type PartyRegistration = CommandIdentity & {
  readonly partyId: string;
  readonly displayName: string;
  readonly taxId?: string;
  readonly customer: boolean;
  readonly seller: boolean;
  readonly supplier?: boolean;
  readonly partner?: boolean;
  readonly sellerUserId?: string;
};

export type PartyRecord = {
  readonly partyId: string;
  readonly displayName: string;
  readonly taxId: string | null;
  readonly customer: boolean;
  readonly seller: boolean;
  readonly supplier: boolean;
  readonly partner: boolean;
  readonly sellerUserId: string | null;
};

export type FinancialAccountKind = "bank" | "cash" | "canje";

export type FinancialAccountOpening = CommandIdentity & {
  readonly accountId: string;
  readonly name: string;
  readonly kind: FinancialAccountKind;
  readonly currency: string;
  readonly includedInCash: boolean;
  readonly movesCash: boolean;
};

export type FinancialAccountRecord = {
  readonly accountId: string;
  readonly name: string;
  readonly kind: FinancialAccountKind;
  readonly currency: string;
  readonly includedInCash: boolean;
  readonly movesCash: boolean;
};

export type SellerAssociation =
  | { readonly outcome: "resolved"; readonly sellerId: string }
  | { readonly outcome: "absent" }
  | { readonly outcome: "ambiguous" };

export async function registerCompany(
  pool: pg.Pool,
  input: CompanyRegistration,
): Promise<CommandSuccess<CompanyProfile>> {
  const legalName = requireText(input.legalName, "legalName");
  return executeCommand(
    pool,
    {
      ...identity(input),
      scope: "organization.company",
      action: "organization.company.register",
      subjectType: "company",
      subjectId: input.workspaceId,
      outboxType: "organization.company.registered",
      payload: { legalName },
    },
    async (client) => {
      await client.query(
        `INSERT INTO organization.company (
           workspace_id, legal_name, legal_form, tax_condition, sales_vat_rate,
           issues_invoice_a, issues_invoice_b, receives_invoice_type, supplier_vat_computable
         ) VALUES ($1, $2, 'srl', 'responsable_inscripto', $3::numeric, true, true, 'C', false)`,
        [input.workspaceId, legalName, DOCUMENTED_SALES_VAT_RATE],
      );
      return companyProfile(input.workspaceId, legalName, null);
    },
  );
}

export async function readCompanyProfile(
  pool: pg.Pool,
  workspaceId: string,
): Promise<CompanyProfile | null> {
  return withTenantDbContext(pool, { tenantContext: { workspaceId } }, async (client) => {
    const result = await client.query<{ legal_name: string; tax_id: string | null }>(
      `SELECT legal_name, tax_id
       FROM organization.company
       WHERE workspace_id = $1`,
      [workspaceId],
    );
    const row = result.rows[0];
    if (row === undefined) {
      return null;
    }
    return companyProfile(workspaceId, row.legal_name, row.tax_id);
  });
}

export async function updateCompanyProfile(
  pool: pg.Pool,
  input: CompanyProfileUpdate,
): Promise<CommandSuccess<CompanyProfile>> {
  const legalName = requireText(input.legalName, "legalName");
  const taxId = formatCompanyTaxId(input.taxId);
  return executeCommand(
    pool,
    {
      ...identity(input),
      scope: "organization.company",
      action: "organization.company.update_profile",
      subjectType: "company",
      subjectId: input.workspaceId,
      outboxType: "organization.company.profile_updated",
      payload: { legalName, taxId },
    },
    async (client) => {
      const updated = await client.query(
        `UPDATE organization.company
         SET legal_name = $2, tax_id = $3
         WHERE workspace_id = $1`,
        [input.workspaceId, legalName, taxId],
      );
      if ((updated.rowCount ?? 0) !== 1) {
        throw new MasterDataError("company profile is missing");
      }
      return companyProfile(input.workspaceId, legalName, taxId);
    },
  );
}

export async function registerParty(
  pool: pg.Pool,
  input: PartyRegistration,
): Promise<CommandSuccess<PartyRecord>> {
  const displayName = requireText(input.displayName, "displayName");
  const taxId = optionalText(input.taxId, "taxId");
  const supplier = input.supplier === true;
  const partner = input.partner === true;
  if (input.customer !== true && input.seller !== true && !supplier && !partner) {
    throw new CommandInputError("a party needs a customer, seller, supplier, or partner role");
  }
  if (input.seller !== true && input.sellerUserId !== undefined) {
    throw new CommandInputError("sellerUserId requires the seller role");
  }
  const sellerUserId =
    input.sellerUserId === undefined ? null : requireText(input.sellerUserId, "sellerUserId");
  const record: PartyRecord = {
    partyId: input.partyId,
    displayName,
    taxId,
    customer: input.customer,
    seller: input.seller,
    supplier,
    partner,
    sellerUserId,
  };
  return executeCommand(
    pool,
    {
      ...identity(input),
      scope: "parties.party",
      action: "parties.party.register",
      subjectType: "party",
      subjectId: input.partyId,
      outboxType: "parties.party.registered",
      payload: record,
    },
    async (client) => {
      if (sellerUserId !== null) {
        const membership = await client.query(
          `SELECT 1 FROM access.membership
           WHERE workspace_id = $1 AND user_id = $2 AND role = 'SELLER' AND status = 'ACTIVE'`,
          [input.workspaceId, sellerUserId],
        );
        if ((membership.rowCount ?? 0) !== 1) {
          throw new MasterDataError("seller user must be an active seller in this workspace");
        }
      }
      await client.query(
        `INSERT INTO parties.party (workspace_id, id, display_name, tax_id)
         VALUES ($1, $2, $3, $4)`,
        [input.workspaceId, input.partyId, displayName, taxId],
      );
      if (input.customer) {
        await client.query(
          `INSERT INTO parties.customer (workspace_id, party_id) VALUES ($1, $2)`,
          [input.workspaceId, input.partyId],
        );
      }
      if (input.seller) {
        await client.query(
          `INSERT INTO parties.seller (workspace_id, party_id, user_id) VALUES ($1, $2, $3)`,
          [input.workspaceId, input.partyId, sellerUserId],
        );
      }
      if (supplier) {
        await client.query(
          `INSERT INTO parties.supplier (workspace_id, party_id) VALUES ($1, $2)`,
          [input.workspaceId, input.partyId],
        );
      }
      if (partner) {
        await client.query(`INSERT INTO parties.partner (workspace_id, party_id) VALUES ($1, $2)`, [
          input.workspaceId,
          input.partyId,
        ]);
      }
      return record;
    },
  );
}

export async function openFinancialAccount(
  pool: pg.Pool,
  input: FinancialAccountOpening,
): Promise<CommandSuccess<FinancialAccountRecord>> {
  const name = requireText(input.name, "name");
  if (input.kind !== "bank" && input.kind !== "cash" && input.kind !== "canje") {
    throw new CommandInputError("kind must be bank, cash, or canje");
  }
  if (input.kind === "canje" && (input.movesCash || input.includedInCash)) {
    throw new CommandInputError(
      "canje cancels a receivable without cash and stays out of the cash total",
    );
  }
  if ((input.kind === "bank" || input.kind === "cash") && input.movesCash !== true) {
    throw new CommandInputError("bank and cash accounts move cash");
  }
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  const record: FinancialAccountRecord = {
    accountId: input.accountId,
    name,
    kind: input.kind,
    currency,
    includedInCash: input.includedInCash,
    movesCash: input.movesCash,
  };
  return executeCommand(
    pool,
    {
      ...identity(input),
      scope: "treasury.financial_account",
      action: "treasury.financial_account.open",
      subjectType: "financial_account",
      subjectId: input.accountId,
      outboxType: "treasury.financial_account.opened",
      payload: record,
    },
    async (client) => {
      await client.query(
        `INSERT INTO treasury.financial_account (
           workspace_id, id, name, kind, currency, included_in_cash, moves_cash
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          input.workspaceId,
          input.accountId,
          name,
          input.kind,
          currency,
          input.includedInCash,
          input.movesCash,
        ],
      );
      return record;
    },
  );
}

export async function readSellerAssociation(
  client: pg.PoolClient,
  workspaceId: string,
  userId: string,
): Promise<SellerAssociation> {
  const result = await client.query<{ party_id: string }>(
    `SELECT party_id::text AS party_id
     FROM parties.seller
     WHERE workspace_id = $1 AND user_id = $2`,
    [workspaceId, userId],
  );
  const first = result.rows[0];
  if (first === undefined) {
    return { outcome: "absent" };
  }
  if (result.rows.length > 1) {
    return { outcome: "ambiguous" };
  }
  return { outcome: "resolved", sellerId: first.party_id };
}

function companyProfile(
  workspaceId: string,
  legalName: string,
  taxId: string | null,
): CompanyProfile {
  return {
    workspaceId,
    legalName,
    taxId,
    legalForm: "srl",
    taxCondition: "responsable_inscripto",
    salesVatRate: DOCUMENTED_SALES_VAT_RATE,
    issuesInvoiceA: true,
    issuesInvoiceB: true,
    receivesInvoiceType: "C",
    supplierVatComputable: false,
  };
}

function identity(input: CommandIdentity): CommandIdentity {
  return {
    workspaceId: input.workspaceId,
    ...(input.actorId === undefined ? {} : { actorId: input.actorId }),
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
  };
}

function requireText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 200) {
    throw new CommandInputError(`${field} is required and must be at most 200 characters`);
  }
  return trimmed;
}

function formatCompanyTaxId(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const digits = normalizeCuit(trimmed);
  if (digits === null) {
    throw new CommandInputError("taxId must be an 11-digit CUIT");
  }
  return formatCuit(digits);
}

function optionalText(value: string | undefined, field: string): string | null {
  if (value === undefined) {
    return null;
  }
  return requireText(value, field);
}
