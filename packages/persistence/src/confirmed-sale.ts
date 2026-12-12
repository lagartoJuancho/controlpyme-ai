/**
 * Confirmed sale (EP-14-009).
 *
 * An active admin confirms a sale the seller closed. The caller enters the net
 * amount. VAT is the company profile rate (0.21), rounded half up to the minor
 * unit, and the total is net plus VAT. The same transaction writes the derived
 * receivable for that total and freezes the seller commission percent. A percent
 * above zero accrues a commission on the net. Cash does not move.
 *
 * The billing axis (billing_status) is independent of the collection axis:
 * pending_invoice (agreed, the accountant has not sent the invoice), invoiced
 * (invoice data attached) or no_invoice (informal sale, VAT zero, total equals
 * net). Attaching invoice data never touches the receivable or the cash.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { accrueSaleCommission } from "./commission.js";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const DOCUMENTED_SALES_VAT_RATE = "0.21";
const MAX_MINOR = 9223372036854775807n;
const MAX_DESCRIPTION = 500;

export class SaleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaleError";
  }
}

/**
 * A billing transition the sale does not allow (for example invoicing a sale
 * that is already invoiced or that was registered without invoice). The message
 * is shown to the user, so it is in Spanish.
 */
export class SaleTransitionError extends SaleError {
  constructor(message: string) {
    super(message);
    this.name = "SaleTransitionError";
  }
}

export class SaleLockedError extends Error {
  constructor() {
    super("La venta ya tiene cobros o cheques y no se puede modificar.");
    this.name = "SaleLockedError";
  }
}

export type SaleSnapshot = {
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly dueDate: string;
  readonly expectedCashDate: string;
  readonly netAmountMinor: string;
  readonly vatAmountMinor: string;
  readonly totalAmountMinor: string;
  readonly receivableOpenAmountMinor: string;
  readonly commissionAmountMinor: string;
  readonly status: "confirmed" | "voided";
};

export type SaleChange = {
  readonly sale: ConfirmedSale;
  readonly before: SaleSnapshot;
  readonly after: SaleSnapshot;
};

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export const BILLING_STATUSES = ["pending_invoice", "invoiced", "no_invoice"] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];
export const INVOICE_TYPES = ["A", "B", "C"] as const;
export type InvoiceType = (typeof INVOICE_TYPES)[number];

/** Fiscal reference of the invoice that documents a sale. The CAE is optional. */
export type InvoiceDraft = {
  readonly invoiceType: InvoiceType;
  readonly pointOfSale: number;
  readonly invoiceNumber: number;
  readonly cae?: string;
};

type SaleFields = {
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly dueDate: string;
  readonly expectedCashDate: string;
  readonly currency: string;
  readonly netAmountMinor: string;
};

/** A correction keeps the billing status the sale already has. */
export type SaleCorrection = CommandIdentity & SaleFields & { readonly saleId: string };

export type SaleConfirmation = CommandIdentity &
  SaleFields & {
    readonly saleId: string;
    /** Defaults to pending_invoice: the agreed sale waits for its invoice. */
    readonly billingStatus?: BillingStatus;
    readonly invoice?: InvoiceDraft;
    /**
     * Roles allowed to create the sale. Defaults to ADMIN. A SELLER may only
     * create a sale for their own seller party. Only the Telegram path passes a
     * wider list; the web controller keeps its own guard.
     */
    readonly actorRoles?: readonly string[];
  };

export type ConfirmedSale = {
  readonly saleId: string;
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly dueDate: string;
  readonly expectedCashDate: string;
  readonly currency: string;
  readonly netAmountMinor: string;
  readonly vatAmountMinor: string;
  readonly totalAmountMinor: string;
  readonly salesVatRate: typeof DOCUMENTED_SALES_VAT_RATE;
  readonly commissionRateSnapshot: string | null;
  readonly billingStatus: BillingStatus;
  readonly invoiceType: InvoiceType | null;
  readonly invoicePointOfSale: number | null;
  readonly invoiceNumber: number | null;
  readonly invoiceCae: string | null;
  readonly collectionState: "pending" | "partial" | "collected" | "voided";
  readonly receivableId: string;
  readonly receivableOpenAmountMinor: string;
  readonly cashMoved: false;
  readonly commissionGenerated: boolean;
  readonly commissionAmountMinor: string;
};

type SaleRow = {
  sale_id: string;
  customer_party_id: string;
  seller_party_id: string;
  description: string;
  sale_date: string;
  due_date: string;
  expected_cash_date: string;
  currency: string;
  net_amount_minor: string;
  vat_amount_minor: string;
  total_amount_minor: string;
  sales_vat_rate: string;
  commission_rate_snapshot: string | null;
  commission_generated: boolean;
  commission_amount_minor: string;
  billing_status: string;
  invoice_type: string | null;
  invoice_point_of_sale: number | null;
  invoice_number: number | null;
  invoice_cae: string | null;
  collection_state: string;
  status?: string;
  receivable_id: string;
  open_amount_minor: string;
  allocated_amount_minor: string;
};

export async function confirmSale(
  pool: pg.Pool,
  input: SaleConfirmation,
): Promise<CommandSuccess<ConfirmedSale>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to confirm a sale");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const description = requireDescription(input.description);
  const saleDate = requireDate(input.saleDate, "saleDate");
  const dueDate = requireDate(input.dueDate, "dueDate");
  const expectedCashDate = requireDate(input.expectedCashDate, "expectedCashDate");
  const saleId = requireToken(input.saleId, "saleId");
  const customerPartyId = requireToken(input.customerPartyId, "customerPartyId");
  const sellerPartyId = requireToken(input.sellerPartyId, "sellerPartyId");
  const net = requireMinor(input.netAmountMinor);
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  const billing = prepareBilling(input.billingStatus ?? "pending_invoice", input.invoice);

  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "sales.sale",
      action: "sales.sale.confirm",
      subjectType: "sale",
      subjectId: saleId,
      outboxType: "sales.sale.confirmed",
      payload: {
        saleId,
        customerPartyId,
        sellerPartyId,
        description,
        saleDate,
        dueDate,
        expectedCashDate,
        currency,
        netAmountMinor: net.toString(),
        billingStatus: billing.billingStatus,
        ...(billing.invoice === null ? {} : { invoice: billing.invoice }),
      },
    },
    async (client) => {
      const role = await requireSaleActor(
        client,
        input.workspaceId,
        actorId,
        input.actorRoles ?? ["ADMIN"],
        "only an active admin can confirm a sale",
      );
      if (role === "SELLER") {
        await requireOwnSellerParty(client, input.workspaceId, actorId, sellerPartyId);
      }

      return writeConfirmedSale(client, {
        workspaceId: input.workspaceId,
        saleId,
        customerPartyId,
        sellerPartyId,
        description,
        saleDate,
        dueDate,
        expectedCashDate,
        currency,
        net,
        billingStatus: billing.billingStatus,
        invoice: billing.invoice,
      });
    },
  );
}

/** Writes the official sale and its receivable. A proposal confirm uses the same write. */
export async function writeConfirmedSale(
  client: pg.PoolClient,
  input: {
    workspaceId: string;
    saleId: string;
    customerPartyId: string;
    sellerPartyId: string;
    description: string;
    saleDate: string;
    dueDate: string;
    expectedCashDate: string;
    currency: string;
    net: bigint;
    billingStatus: BillingStatus;
    invoice: InvoiceDraft | null;
  },
): Promise<ConfirmedSale> {
  const company = await client.query<{ sales_vat_rate: string }>(
    `SELECT sales_vat_rate::text AS sales_vat_rate
         FROM organization.company
         WHERE workspace_id = $1`,
    [input.workspaceId],
  );
  const rate = company.rows[0]?.sales_vat_rate;
  if ((company.rowCount ?? 0) !== 1 || rate === undefined || !isDocumentedVatRate(rate)) {
    throw new SaleError("the company profile with sales VAT 0.21 is required");
  }

  const customer = await client.query(
    `SELECT 1
         FROM parties.customer AS customer
         JOIN parties.party AS party
           ON party.workspace_id = customer.workspace_id AND party.id = customer.party_id
         WHERE customer.workspace_id = $1
           AND customer.party_id = $2
           AND party.status = 'active'`,
    [input.workspaceId, input.customerPartyId],
  );
  if ((customer.rowCount ?? 0) !== 1) {
    throw new SaleError("customer must be an active customer in this workspace");
  }

  const seller = await client.query<{ commission_rate: string }>(
    `SELECT seller.commission_rate::text AS commission_rate
         FROM parties.seller AS seller
         JOIN parties.party AS party
           ON party.workspace_id = seller.workspace_id AND party.id = seller.party_id
         WHERE seller.workspace_id = $1
           AND seller.party_id = $2
           AND party.status = 'active'`,
    [input.workspaceId, input.sellerPartyId],
  );
  const sellerRate = seller.rows[0]?.commission_rate;
  if ((seller.rowCount ?? 0) !== 1 || sellerRate === undefined) {
    throw new SaleError("seller must be an active seller in this workspace");
  }
  let commission: { percent: string; amount: bigint };
  try {
    commission = accrueSaleCommission({ net: input.net, commissionPercent: sellerRate });
  } catch (error) {
    throw new SaleError(
      error instanceof Error ? error.message : "seller commission is not readable",
    );
  }

  // A no_invoice sale carries no VAT: its total is its net (the legal basis of the sale).
  const vat = input.billingStatus === "no_invoice" ? 0n : (input.net * 21n + 50n) / 100n;
  const total = input.net + vat;
  if (total > MAX_MINOR) {
    throw new SaleError("sale total does not fit a money amount");
  }
  const receivableId = randomUUID();
  const confirmed = confirmedSale({
    saleId: input.saleId,
    customerPartyId: input.customerPartyId,
    sellerPartyId: input.sellerPartyId,
    description: input.description,
    saleDate: input.saleDate,
    dueDate: input.dueDate,
    expectedCashDate: input.expectedCashDate,
    currency: input.currency,
    net: input.net,
    vat,
    total,
    receivableId,
    commissionPercent: commission.percent,
    commissionAmount: commission.amount,
    billingStatus: input.billingStatus,
    invoice: input.invoice,
  });

  await client.query(
    `INSERT INTO sales.sale (
           workspace_id, id, customer_party_id, seller_party_id, description,
           sale_date, due_date, expected_cash_date, currency,
           net_amount_minor, vat_amount_minor, total_amount_minor, sales_vat_rate,
           commission_rate_snapshot, billing_status, invoice_type, invoice_point_of_sale,
           invoice_number, invoice_cae, collection_state
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9,
           $10, $11, $12, $13::numeric,
           $14::numeric, $15, $16, $17,
           $18, $19, 'pending'
         )`,
    [
      input.workspaceId,
      input.saleId,
      input.customerPartyId,
      input.sellerPartyId,
      input.description,
      input.saleDate,
      input.dueDate,
      input.expectedCashDate,
      input.currency,
      input.net.toString(),
      vat.toString(),
      total.toString(),
      DOCUMENTED_SALES_VAT_RATE,
      commission.percent,
      input.billingStatus,
      input.invoice?.invoiceType ?? null,
      input.invoice?.pointOfSale ?? null,
      input.invoice?.invoiceNumber ?? null,
      input.invoice?.cae ?? null,
    ],
  );
  await client.query(
    `INSERT INTO sales.receivable (
           workspace_id, id, sale_id, currency,
           original_amount_minor, collected_amount_minor, open_amount_minor
         ) VALUES ($1, $2, $3, $4, $5, 0, $5)`,
    [input.workspaceId, receivableId, input.saleId, input.currency, total.toString()],
  );
  if (commission.amount > 0n) {
    await client.query(
      `INSERT INTO commissions.sale_commission (
           workspace_id, id, sale_id, seller_party_id, currency, accrued_amount_minor
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        input.workspaceId,
        randomUUID(),
        input.saleId,
        input.sellerPartyId,
        input.currency,
        commission.amount.toString(),
      ],
    );
  }
  return confirmed;
}

export async function correctConfirmedSale(
  pool: pg.Pool,
  input: SaleCorrection,
): Promise<CommandSuccess<SaleChange>> {
  const prepared = prepareSaleWrite(input, "actorId is required to correct a sale");
  return executeCommand(
    pool,
    commandSpec(input, prepared, "sales.sale.correct", "sales.sale.corrected"),
    async (client) => {
      await requireActiveAdmin(client, input.workspaceId, prepared.actorId);
      const current = await lockConfirmedSale(client, input.workspaceId, prepared.saleId);
      await rejectIfLinked(client, input.workspaceId, prepared.saleId);
      const next = await pricedSale(client, input.workspaceId, prepared, current);
      await client.query(
        `UPDATE sales.sale
         SET customer_party_id = $3, seller_party_id = $4, description = $5,
             sale_date = $6, due_date = $7, expected_cash_date = $8,
             net_amount_minor = $9, vat_amount_minor = $10, total_amount_minor = $11,
             commission_rate_snapshot = $12::numeric
         WHERE workspace_id = $1 AND id = $2 AND status = 'confirmed'`,
        [
          input.workspaceId,
          prepared.saleId,
          prepared.customerPartyId,
          prepared.sellerPartyId,
          prepared.description,
          prepared.saleDate,
          prepared.dueDate,
          prepared.expectedCashDate,
          next.net.toString(),
          next.vat.toString(),
          next.total.toString(),
          next.commission.percent,
        ],
      );
      await client.query(
        `UPDATE sales.receivable
         SET original_amount_minor = $3, open_amount_minor = $3
         WHERE workspace_id = $1 AND sale_id = $2 AND collected_amount_minor = 0`,
        [input.workspaceId, prepared.saleId, next.total.toString()],
      );
      await replaceCommission(client, {
        workspaceId: input.workspaceId,
        saleId: prepared.saleId,
        sellerPartyId: prepared.sellerPartyId,
        currency: prepared.currency,
        commissionId: current.commission_id,
        amount: next.commission.amount,
      });
      const sale = await readSaleRow(client, input.workspaceId, prepared.saleId);
      return {
        sale,
        before: snapshotOf(current),
        after: snapshotOf({
          ...current,
          customer_party_id: prepared.customerPartyId,
          seller_party_id: prepared.sellerPartyId,
          description: prepared.description,
          sale_date: prepared.saleDate,
          due_date: prepared.dueDate,
          expected_cash_date: prepared.expectedCashDate,
          net_amount_minor: next.net.toString(),
          vat_amount_minor: next.vat.toString(),
          total_amount_minor: next.total.toString(),
          open_amount_minor: next.total.toString(),
          commission_amount_minor: next.commission.amount.toString(),
          status: "confirmed",
        }),
      };
    },
  );
}

export async function voidConfirmedSale(
  pool: pg.Pool,
  input: CommandIdentity & {
    readonly saleId: string;
    readonly reason?: string;
    readonly actorRoles?: readonly string[];
  },
): Promise<CommandSuccess<SaleChange>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to void a sale");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const saleId = requireToken(input.saleId, "saleId");
  const reason = input.reason?.trim() ?? "";
  if (reason.length > MAX_DESCRIPTION) {
    throw new CommandInputError("reason must be at most 500 characters");
  }
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "sales.sale",
      action: "sales.sale.void",
      subjectType: "sale",
      subjectId: saleId,
      outboxType: "sales.sale.voided",
      payload: { saleId, ...(reason === "" ? {} : { reason }) },
    },
    async (client) => {
      const role = await requireSaleActor(
        client,
        input.workspaceId,
        actorId,
        input.actorRoles ?? ["ADMIN"],
        "only an active admin can change a confirmed sale",
      );
      const current = await lockConfirmedSale(client, input.workspaceId, saleId);
      if (role === "SELLER") {
        await requireOwnSellerParty(client, input.workspaceId, actorId, current.seller_party_id);
      }
      await rejectIfLinked(client, input.workspaceId, saleId);
      await client.query(
        `UPDATE sales.sale SET status = 'voided' WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, saleId],
      );
      await client.query(
        `UPDATE sales.receivable
         SET open_amount_minor = 0
         WHERE workspace_id = $1 AND sale_id = $2 AND collected_amount_minor = 0`,
        [input.workspaceId, saleId],
      );
      if (current.commission_id !== null) {
        await client.query(
          `DELETE FROM commissions.sale_commission AS commission
           WHERE commission.workspace_id = $1 AND commission.id = $2
             AND NOT EXISTS (
               SELECT 1 FROM commissions.commission_payment AS payment
               WHERE payment.workspace_id = commission.workspace_id
                 AND payment.sale_commission_id = commission.id
             )`,
          [input.workspaceId, current.commission_id],
        );
      }
      const sale = await readSaleRow(client, input.workspaceId, saleId);
      return {
        sale,
        before: snapshotOf(current),
        after: snapshotOf({
          ...current,
          status: "voided",
          open_amount_minor: "0",
          commission_amount_minor: "0",
        }),
      };
    },
  );
}

/** Attaches the invoice to a pending_invoice sale. The receivable and the cash do not change. */
export type SaleInvoicing = CommandIdentity & {
  readonly saleId: string;
  readonly invoice: InvoiceDraft;
  /** Defaults to ADMIN and OPERATOR. The Telegram path also allows ACCOUNTANT. */
  readonly actorRoles?: readonly string[];
};

export async function invoiceConfirmedSale(
  pool: pg.Pool,
  input: SaleInvoicing,
): Promise<CommandSuccess<ConfirmedSale>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to register an invoice");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const saleId = requireToken(input.saleId, "saleId");
  const invoice = prepareInvoice(input.invoice);
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "sales.sale",
      action: "sales.sale.invoice",
      subjectType: "sale",
      subjectId: saleId,
      outboxType: "sales.sale.invoiced",
      payload: { saleId, invoice },
    },
    async (client) => {
      await requireActiveRole(
        client,
        input.workspaceId,
        actorId,
        input.actorRoles ?? ["ADMIN", "OPERATOR"],
        "only an active admin or operator can register an invoice",
      );
      const current = await lockSaleForInvoicing(client, input.workspaceId, saleId);
      if (current.status === "voided") {
        throw new SaleTransitionError("La venta está anulada y no se puede facturar.");
      }
      if (current.billing_status === "invoiced") {
        throw new SaleTransitionError("La venta ya está facturada.");
      }
      if (current.billing_status === "no_invoice") {
        throw new SaleTransitionError("La venta quedó sin factura y no se puede facturar después.");
      }
      await client.query(
        `UPDATE sales.sale
         SET billing_status = 'invoiced', invoice_type = $3, invoice_point_of_sale = $4,
             invoice_number = $5, invoice_cae = $6
         WHERE workspace_id = $1 AND id = $2 AND billing_status = 'pending_invoice'`,
        [
          input.workspaceId,
          saleId,
          invoice.invoiceType,
          invoice.pointOfSale,
          invoice.invoiceNumber,
          invoice.cae ?? null,
        ],
      );
      return readSaleRow(client, input.workspaceId, saleId);
    },
  );
}

export type SaleBillingChange = CommandIdentity & {
  readonly saleId: string;
  /** Only pending_invoice <-> no_invoice. An invoiced sale changes through its invoice. */
  readonly billingStatus: "pending_invoice" | "no_invoice";
  readonly actorRoles?: readonly string[];
};

/**
 * Switches an unpaid, not yet invoiced sale between pending_invoice and no_invoice.
 * VAT and the receivable are recalculated in the same transaction, so the total
 * always equals what the receivable owes. A sale with any collection or check
 * is locked.
 */
export async function changeSaleBillingStatus(
  pool: pg.Pool,
  input: SaleBillingChange,
): Promise<CommandSuccess<ConfirmedSale>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to change billing");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const saleId = requireToken(input.saleId, "saleId");
  if (input.billingStatus !== "pending_invoice" && input.billingStatus !== "no_invoice") {
    throw new CommandInputError("billingStatus must be pending_invoice or no_invoice");
  }
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "sales.sale",
      action: "sales.sale.billing_change",
      subjectType: "sale",
      subjectId: saleId,
      outboxType: "sales.sale.billing_changed",
      payload: { saleId, billingStatus: input.billingStatus },
    },
    async (client) => {
      const role = await requireSaleActor(
        client,
        input.workspaceId,
        actorId,
        input.actorRoles ?? ["ADMIN"],
        "only an active admin can change billing",
      );
      const current = await lockConfirmedSale(client, input.workspaceId, saleId);
      if (role === "SELLER") {
        await requireOwnSellerParty(client, input.workspaceId, actorId, current.seller_party_id);
      }
      if (current.billing_status === "invoiced") {
        throw new SaleTransitionError("La venta ya está facturada y no se puede cambiar.");
      }
      if (current.billing_status === input.billingStatus) {
        throw new SaleTransitionError("La venta ya tiene esa facturación.");
      }
      await rejectIfLinked(client, input.workspaceId, saleId);
      const net = BigInt(current.net_amount_minor);
      const vat = input.billingStatus === "no_invoice" ? 0n : (net * 21n + 50n) / 100n;
      const total = net + vat;
      if (total > MAX_MINOR) {
        throw new SaleError("sale total exceeds a money amount");
      }
      await client.query(
        `UPDATE sales.sale
         SET billing_status = $3, vat_amount_minor = $4, total_amount_minor = $5
         WHERE workspace_id = $1 AND id = $2 AND status = 'confirmed'`,
        [input.workspaceId, saleId, input.billingStatus, vat.toString(), total.toString()],
      );
      await client.query(
        `UPDATE sales.receivable
         SET original_amount_minor = $3, open_amount_minor = $3
         WHERE workspace_id = $1 AND sale_id = $2 AND collected_amount_minor = 0`,
        [input.workspaceId, saleId, total.toString()],
      );
      return readSaleRow(client, input.workspaceId, saleId);
    },
  );
}

export type SaleInvoiceRevert = CommandIdentity & {
  readonly saleId: string;
  readonly actorRoles?: readonly string[];
};

/**
 * Undoes an invoice attached by mistake: invoiced -> pending_invoice and the
 * fiscal reference is cleared. Refused once the sale has any collection, because
 * the receivable already depends on the sale being collected.
 */
export async function revertSaleInvoice(
  pool: pg.Pool,
  input: SaleInvoiceRevert,
): Promise<CommandSuccess<ConfirmedSale>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to revert an invoice");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const saleId = requireToken(input.saleId, "saleId");
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "sales.sale",
      action: "sales.sale.invoice_revert",
      subjectType: "sale",
      subjectId: saleId,
      outboxType: "sales.sale.invoice_reverted",
      payload: { saleId },
    },
    async (client) => {
      await requireSaleActor(
        client,
        input.workspaceId,
        actorId,
        input.actorRoles ?? ["ADMIN", "OPERATOR"],
        "only an active admin or operator can revert an invoice",
      );
      const current = await lockSaleForInvoicing(client, input.workspaceId, saleId);
      if (current.status === "voided") {
        throw new SaleTransitionError("La venta está anulada.");
      }
      if (current.billing_status !== "invoiced") {
        throw new SaleTransitionError("La venta no tiene factura para deshacer.");
      }
      const collected = await client.query(
        `SELECT 1 FROM reconciliation.collection_sale_allocation AS allocation
         WHERE allocation.workspace_id = $1 AND allocation.sale_id = $2
         LIMIT 1`,
        [input.workspaceId, saleId],
      );
      if ((collected.rowCount ?? 0) > 0) {
        throw new SaleTransitionError(
          "La venta ya tiene cobros y su factura no se puede deshacer.",
        );
      }
      await client.query(
        `UPDATE sales.sale
         SET billing_status = 'pending_invoice', invoice_type = NULL, invoice_point_of_sale = NULL,
             invoice_number = NULL, invoice_cae = NULL
         WHERE workspace_id = $1 AND id = $2 AND billing_status = 'invoiced'`,
        [input.workspaceId, saleId],
      );
      return readSaleRow(client, input.workspaceId, saleId);
    },
  );
}

/**
 * Active role check for a sale command. Returns the role the actor holds so a
 * caller can apply the seller ownership rule.
 */
async function requireSaleActor(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  roles: readonly string[],
  message: string,
): Promise<string> {
  const membership = await client.query<{ role: string }>(
    `SELECT role::text AS role FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, roles],
  );
  const role = membership.rows[0]?.role;
  if ((membership.rowCount ?? 0) !== 1 || role === undefined) {
    throw new SaleError(message);
  }
  return role;
}

async function requireOwnSellerParty(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  sellerPartyId: string,
): Promise<void> {
  const seller = await client.query(
    `SELECT 1 FROM parties.seller
     WHERE workspace_id = $1 AND party_id = $2 AND user_id = $3`,
    [workspaceId, sellerPartyId, actorId],
  );
  if ((seller.rowCount ?? 0) !== 1) {
    throw new SaleError("a seller can only change that seller's own sale");
  }
}

export async function listConfirmedSales(
  pool: pg.Pool,
  workspaceId: string,
  actorId?: string,
  range: { year: number | null; month: number | null } = { year: null, month: null },
): Promise<readonly ConfirmedSale[]> {
  requireToken(workspaceId, "workspaceId");
  const period = requirePeriod(range);
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const result = await client.query<SaleRow>(
        `${SALE_SELECT}
         WHERE sale.workspace_id = $1
           AND ($2::int IS NULL OR EXTRACT(YEAR FROM sale.sale_date) = $2)
           AND ($3::int IS NULL OR EXTRACT(MONTH FROM sale.sale_date) = $3)
         ORDER BY sale.sale_date, sale.id`,
        [workspaceId, period.year, period.month],
      );
      return result.rows.map(toConfirmedSale);
    },
  );
}

export async function readConfirmedSale(
  pool: pg.Pool,
  workspaceId: string,
  saleId: string,
  actorId?: string,
): Promise<ConfirmedSale> {
  requireToken(workspaceId, "workspaceId");
  const id = requireToken(saleId, "saleId");
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const result = await client.query<SaleRow>(
        `${SALE_SELECT}
         WHERE sale.workspace_id = $1 AND sale.id = $2`,
        [workspaceId, id],
      );
      const row = result.rows[0];
      if (row === undefined) {
        throw new SaleError("confirmed sale was not found");
      }
      return toConfirmedSale(row);
    },
  );
}

export type PendingInvoiceSale = {
  readonly saleId: string;
  readonly customerPartyId: string;
  readonly customerName: string;
  readonly customerTaxId: string | null;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly netAmountMinor: string;
  readonly totalAmountMinor: string;
};

/** Confirmed sales still waiting for their invoice, newest first. Read for matching. */
export async function listPendingInvoiceSales(
  pool: pg.Pool,
  workspaceId: string,
  actorId?: string,
): Promise<readonly PendingInvoiceSale[]> {
  requireToken(workspaceId, "workspaceId");
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const result = await client.query<{
        sale_id: string;
        customer_party_id: string;
        customer_name: string;
        customer_tax_id: string | null;
        seller_party_id: string;
        description: string;
        sale_date: string;
        net_amount_minor: string;
        total_amount_minor: string;
      }>(
        `SELECT sale.id::text AS sale_id,
                sale.customer_party_id::text AS customer_party_id,
                party.display_name AS customer_name,
                party.tax_id AS customer_tax_id,
                sale.seller_party_id::text AS seller_party_id,
                sale.description,
                sale.sale_date::text AS sale_date,
                sale.net_amount_minor::text AS net_amount_minor,
                sale.total_amount_minor::text AS total_amount_minor
         FROM sales.sale AS sale
         JOIN parties.party AS party
           ON party.workspace_id = sale.workspace_id AND party.id = sale.customer_party_id
         WHERE sale.workspace_id = $1
           AND sale.status = 'confirmed'
           AND sale.billing_status = 'pending_invoice'
         ORDER BY sale.sale_date DESC, sale.id
         LIMIT 500`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        saleId: row.sale_id,
        customerPartyId: row.customer_party_id,
        customerName: row.customer_name,
        customerTaxId: row.customer_tax_id,
        sellerPartyId: row.seller_party_id,
        description: row.description,
        saleDate: row.sale_date,
        netAmountMinor: row.net_amount_minor,
        totalAmountMinor: row.total_amount_minor,
      }));
    },
  );
}

const SALE_SELECT = `SELECT
         sale.id::text AS sale_id,
         sale.customer_party_id::text AS customer_party_id,
         sale.seller_party_id::text AS seller_party_id,
         sale.description,
         sale.sale_date::text AS sale_date,
         sale.due_date::text AS due_date,
         sale.expected_cash_date::text AS expected_cash_date,
         sale.currency,
         sale.net_amount_minor::text AS net_amount_minor,
         sale.vat_amount_minor::text AS vat_amount_minor,
         sale.total_amount_minor::text AS total_amount_minor,
         sale.sales_vat_rate::text AS sales_vat_rate,
         sale.commission_rate_snapshot::text AS commission_rate_snapshot,
         (commission.id IS NOT NULL) AS commission_generated,
         COALESCE(commission.accrued_amount_minor, 0)::text AS commission_amount_minor,
         sale.billing_status,
         sale.invoice_type,
         sale.invoice_point_of_sale,
         sale.invoice_number,
         sale.invoice_cae,
         sale.collection_state,
         sale.status,
         receivable.id::text AS receivable_id,
         receivable.open_amount_minor::text AS open_amount_minor,
         (
           COALESCE((
             SELECT SUM(allocation.amount_minor)
             FROM reconciliation.collection_sale_allocation AS allocation
             WHERE allocation.workspace_id = sale.workspace_id
               AND allocation.sale_id = sale.id
           ), 0)
           -
           COALESCE((
             SELECT SUM(reversal.amount_minor)
             FROM reconciliation.collection_allocation_reversal AS reversal
             WHERE reversal.workspace_id = sale.workspace_id
               AND reversal.sale_id = sale.id
           ), 0)
         )::text AS allocated_amount_minor
       FROM sales.sale AS sale
       JOIN sales.receivable AS receivable
         ON receivable.workspace_id = sale.workspace_id
        AND receivable.sale_id = sale.id
       LEFT JOIN commissions.sale_commission AS commission
         ON commission.workspace_id = sale.workspace_id
        AND commission.sale_id = sale.id`;

function confirmedSale(input: {
  saleId: string;
  customerPartyId: string;
  sellerPartyId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  expectedCashDate: string;
  currency: string;
  net: bigint;
  vat: bigint;
  total: bigint;
  receivableId: string;
  commissionPercent: string;
  commissionAmount: bigint;
  billingStatus: BillingStatus;
  invoice: InvoiceDraft | null;
}): ConfirmedSale {
  return {
    saleId: input.saleId,
    customerPartyId: input.customerPartyId,
    sellerPartyId: input.sellerPartyId,
    description: input.description,
    saleDate: input.saleDate,
    dueDate: input.dueDate,
    expectedCashDate: input.expectedCashDate,
    currency: input.currency,
    netAmountMinor: input.net.toString(),
    vatAmountMinor: input.vat.toString(),
    totalAmountMinor: input.total.toString(),
    salesVatRate: DOCUMENTED_SALES_VAT_RATE,
    commissionRateSnapshot: input.commissionPercent,
    billingStatus: input.billingStatus,
    invoiceType: input.invoice?.invoiceType ?? null,
    invoicePointOfSale: input.invoice?.pointOfSale ?? null,
    invoiceNumber: input.invoice?.invoiceNumber ?? null,
    invoiceCae: input.invoice?.cae ?? null,
    collectionState: "pending",
    receivableId: input.receivableId,
    receivableOpenAmountMinor: input.total.toString(),
    cashMoved: false,
    commissionGenerated: input.commissionAmount > 0n,
    commissionAmountMinor: input.commissionAmount.toString(),
  };
}

function toConfirmedSale(row: SaleRow): ConfirmedSale {
  const originalOpen = BigInt(row.open_amount_minor);
  const allocated = BigInt(row.allocated_amount_minor);
  const status = row.status ?? "confirmed";
  if (
    !isDocumentedVatRate(row.sales_vat_rate) ||
    !isStoredCommissionPercent(row.commission_rate_snapshot) ||
    row.commission_generated !== BigInt(row.commission_amount_minor) > 0n ||
    !isBillingStatus(row.billing_status) ||
    (row.billing_status === "no_invoice" && BigInt(row.vat_amount_minor) !== 0n) ||
    (row.billing_status !== "invoiced" && row.invoice_type !== null) ||
    row.collection_state !== "pending" ||
    allocated < 0n ||
    allocated > originalOpen
  ) {
    throw new SaleError("stored sale does not match the confirmed-sale rules");
  }
  const open = originalOpen - allocated;
  const collectionState =
    status === "voided"
      ? "voided"
      : open === originalOpen
        ? "pending"
        : open === 0n
          ? "collected"
          : "partial";
  return {
    saleId: row.sale_id,
    customerPartyId: row.customer_party_id,
    sellerPartyId: row.seller_party_id,
    description: row.description,
    saleDate: row.sale_date,
    dueDate: row.due_date,
    expectedCashDate: row.expected_cash_date,
    currency: row.currency.trim(),
    netAmountMinor: row.net_amount_minor,
    vatAmountMinor: row.vat_amount_minor,
    totalAmountMinor: row.total_amount_minor,
    salesVatRate: DOCUMENTED_SALES_VAT_RATE,
    commissionRateSnapshot: row.commission_rate_snapshot,
    billingStatus: row.billing_status,
    invoiceType: invoiceTypeOf(row.invoice_type),
    invoicePointOfSale: row.invoice_point_of_sale,
    invoiceNumber: row.invoice_number,
    invoiceCae: row.invoice_cae,
    collectionState,
    receivableId: row.receivable_id,
    receivableOpenAmountMinor: status === "voided" ? "0" : open.toString(),
    cashMoved: false,
    commissionGenerated: row.commission_generated,
    commissionAmountMinor: row.commission_amount_minor,
  };
}

type PreparedSale = {
  actorId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  expectedCashDate: string;
  saleId: string;
  customerPartyId: string;
  sellerPartyId: string;
  net: bigint;
  currency: string;
};

type LockedSale = {
  customer_party_id: string;
  seller_party_id: string;
  description: string;
  sale_date: string;
  due_date: string;
  expected_cash_date: string;
  currency: string;
  net_amount_minor: string;
  vat_amount_minor: string;
  total_amount_minor: string;
  open_amount_minor: string;
  commission_rate_snapshot: string;
  commission_amount_minor: string;
  commission_id: string | null;
  billing_status: string;
  status: "confirmed" | "voided";
};

function prepareSaleWrite(input: SaleCorrection, actorMessage: string): PreparedSale {
  if (input.actorId === undefined) {
    throw new CommandInputError(actorMessage);
  }
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  return {
    actorId: requireToken(input.actorId, "actorId"),
    description: requireDescription(input.description),
    saleDate: requireDate(input.saleDate, "saleDate"),
    dueDate: requireDate(input.dueDate, "dueDate"),
    expectedCashDate: requireDate(input.expectedCashDate, "expectedCashDate"),
    saleId: requireToken(input.saleId, "saleId"),
    customerPartyId: requireToken(input.customerPartyId, "customerPartyId"),
    sellerPartyId: requireToken(input.sellerPartyId, "sellerPartyId"),
    net: requireMinor(input.netAmountMinor),
    currency,
  };
}

function commandSpec(
  input: SaleCorrection,
  prepared: PreparedSale,
  action: string,
  outboxType: string,
) {
  return {
    workspaceId: input.workspaceId,
    actorId: prepared.actorId,
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    scope: "sales.sale",
    action,
    subjectType: "sale",
    subjectId: prepared.saleId,
    outboxType,
    payload: {
      saleId: prepared.saleId,
      customerPartyId: prepared.customerPartyId,
      sellerPartyId: prepared.sellerPartyId,
      description: prepared.description,
      saleDate: prepared.saleDate,
      dueDate: prepared.dueDate,
      expectedCashDate: prepared.expectedCashDate,
      currency: prepared.currency,
      netAmountMinor: prepared.net.toString(),
    },
  };
}

function requirePeriod(range: { year: number | null; month: number | null }): {
  year: number | null;
  month: number | null;
} {
  if (range.month !== null && range.year === null) {
    throw new CommandInputError("month requires a year");
  }
  if (
    range.year !== null &&
    (!Number.isInteger(range.year) || range.year < 1 || range.year > 9999)
  ) {
    throw new CommandInputError("year must be a calendar year");
  }
  if (
    range.month !== null &&
    (!Number.isInteger(range.month) || range.month < 1 || range.month > 12)
  ) {
    throw new CommandInputError("month must be from 1 to 12");
  }
  return range;
}

async function requireActiveAdmin(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
): Promise<void> {
  const membership = await client.query(
    `SELECT 1 FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND role = 'ADMIN' AND status = 'ACTIVE'`,
    [workspaceId, actorId],
  );
  if ((membership.rowCount ?? 0) !== 1) {
    throw new SaleError("only an active admin can change a confirmed sale");
  }
}

async function lockConfirmedSale(
  client: pg.PoolClient,
  workspaceId: string,
  saleId: string,
): Promise<LockedSale> {
  const result = await client.query<LockedSale>(
    `SELECT sale.customer_party_id::text, sale.seller_party_id::text, sale.description,
            sale.sale_date::text, sale.due_date::text, sale.expected_cash_date::text, sale.currency,
            sale.net_amount_minor::text, sale.vat_amount_minor::text, sale.total_amount_minor::text,
            receivable.open_amount_minor::text, sale.commission_rate_snapshot::text,
            commission.id::text AS commission_id,
            COALESCE(commission.accrued_amount_minor, 0)::text AS commission_amount_minor,
            sale.billing_status, sale.status
     FROM sales.sale AS sale
     JOIN sales.receivable AS receivable
       ON receivable.workspace_id = sale.workspace_id AND receivable.sale_id = sale.id
     LEFT JOIN commissions.sale_commission AS commission
       ON commission.workspace_id = sale.workspace_id AND commission.sale_id = sale.id
     WHERE sale.workspace_id = $1 AND sale.id = $2
     FOR UPDATE OF sale`,
    [workspaceId, saleId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    throw new SaleError("sale was not found");
  }
  if (row.status !== "confirmed") {
    throw new SaleError("only a confirmed sale can change");
  }
  return row;
}

async function rejectIfLinked(
  client: pg.PoolClient,
  workspaceId: string,
  saleId: string,
): Promise<void> {
  const linked = await client.query(
    `SELECT 1
     WHERE EXISTS (
       SELECT 1 FROM reconciliation.collection_sale_allocation AS allocation
       WHERE allocation.workspace_id = $1 AND allocation.sale_id = $2
     ) OR EXISTS (
       SELECT 1 FROM treasury.received_check AS received
       JOIN reconciliation.collection_sale_allocation AS allocation
         ON allocation.workspace_id = received.workspace_id
        AND allocation.collection_id = received.collection_id
       WHERE received.workspace_id = $1 AND allocation.sale_id = $2
     ) OR EXISTS (
       SELECT 1 FROM commissions.commission_payment AS payment
       JOIN commissions.sale_commission AS commission
         ON commission.workspace_id = payment.workspace_id
        AND commission.id = payment.sale_commission_id
       WHERE payment.workspace_id = $1 AND commission.sale_id = $2
     )`,
    [workspaceId, saleId],
  );
  if ((linked.rowCount ?? 0) > 0) {
    throw new SaleLockedError();
  }
}

async function pricedSale(
  client: pg.PoolClient,
  workspaceId: string,
  prepared: PreparedSale,
  current: LockedSale,
): Promise<{
  net: bigint;
  vat: bigint;
  total: bigint;
  commission: { amount: bigint; percent: string };
}> {
  const company = await client.query<{ sales_vat_rate: string }>(
    `SELECT sales_vat_rate::text AS sales_vat_rate
     FROM organization.company
     WHERE workspace_id = $1`,
    [workspaceId],
  );
  const rate = company.rows[0]?.sales_vat_rate;
  if ((company.rowCount ?? 0) !== 1 || rate === undefined || !isDocumentedVatRate(rate)) {
    throw new SaleError("the company profile with sales VAT 0.21 is required");
  }
  const customer = await client.query(
    `SELECT 1
     FROM parties.customer AS customer
     JOIN parties.party AS party
       ON party.workspace_id = customer.workspace_id AND party.id = customer.party_id
     WHERE customer.workspace_id = $1
       AND customer.party_id = $2
       AND party.status = 'active'`,
    [workspaceId, prepared.customerPartyId],
  );
  if ((customer.rowCount ?? 0) !== 1) {
    throw new SaleError("customer must be an active customer in this workspace");
  }
  const seller = await client.query<{ commission_rate: string }>(
    `SELECT seller.commission_rate::text AS commission_rate
     FROM parties.seller AS seller
     JOIN parties.party AS party
       ON party.workspace_id = seller.workspace_id AND party.id = seller.party_id
     WHERE seller.workspace_id = $1
       AND seller.party_id = $2
       AND party.status = 'active'`,
    [workspaceId, prepared.sellerPartyId],
  );
  const sellerRate = seller.rows[0]?.commission_rate;
  if ((seller.rowCount ?? 0) !== 1 || sellerRate === undefined) {
    throw new SaleError("seller must be an active seller in this workspace");
  }
  const vat = current.billing_status === "no_invoice" ? 0n : (prepared.net * 21n + 50n) / 100n;
  const total = prepared.net + vat;
  if (total > MAX_MINOR) {
    throw new SaleError("sale total exceeds a money amount");
  }
  const percent =
    prepared.sellerPartyId === current.seller_party_id
      ? current.commission_rate_snapshot
      : sellerRate;
  const commission = accrueSaleCommission({ net: prepared.net, commissionPercent: percent });
  return { net: prepared.net, vat, total, commission };
}

async function replaceCommission(
  client: pg.PoolClient,
  input: {
    workspaceId: string;
    saleId: string;
    sellerPartyId: string;
    currency: string;
    commissionId: string | null;
    amount: bigint;
  },
): Promise<void> {
  if (input.amount === 0n) {
    if (input.commissionId !== null) {
      await client.query(
        "DELETE FROM commissions.sale_commission WHERE workspace_id = $1 AND id = $2",
        [input.workspaceId, input.commissionId],
      );
    }
    return;
  }
  if (input.commissionId !== null) {
    await client.query(
      `UPDATE commissions.sale_commission
       SET seller_party_id = $3, accrued_amount_minor = $4
       WHERE workspace_id = $1 AND id = $2`,
      [input.workspaceId, input.commissionId, input.sellerPartyId, input.amount.toString()],
    );
    return;
  }
  await client.query(
    `INSERT INTO commissions.sale_commission (
       workspace_id, id, sale_id, seller_party_id, currency, accrued_amount_minor
     ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      input.workspaceId,
      randomUUID(),
      input.saleId,
      input.sellerPartyId,
      input.currency,
      input.amount.toString(),
    ],
  );
}

async function readSaleRow(
  client: pg.PoolClient,
  workspaceId: string,
  saleId: string,
): Promise<ConfirmedSale> {
  const result = await client.query<SaleRow>(
    `${SALE_SELECT} WHERE sale.workspace_id = $1 AND sale.id = $2`,
    [workspaceId, saleId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    throw new SaleError("sale was not found");
  }
  return toConfirmedSale(row);
}

function snapshotOf(row: LockedSale): SaleSnapshot {
  return {
    customerPartyId: row.customer_party_id,
    sellerPartyId: row.seller_party_id,
    description: row.description,
    saleDate: row.sale_date,
    dueDate: row.due_date,
    expectedCashDate: row.expected_cash_date,
    netAmountMinor: row.net_amount_minor,
    vatAmountMinor: row.vat_amount_minor,
    totalAmountMinor: row.total_amount_minor,
    receivableOpenAmountMinor: row.open_amount_minor,
    commissionAmountMinor: row.commission_amount_minor,
    status: row.status,
  };
}

async function requireActiveRole(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  roles: readonly string[],
  message: string,
): Promise<void> {
  const membership = await client.query(
    `SELECT 1 FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, roles],
  );
  if ((membership.rowCount ?? 0) !== 1) {
    throw new SaleError(message);
  }
}

async function lockSaleForInvoicing(
  client: pg.PoolClient,
  workspaceId: string,
  saleId: string,
): Promise<{ billing_status: string; status: string }> {
  const result = await client.query<{ billing_status: string; status: string }>(
    `SELECT billing_status, status FROM sales.sale
     WHERE workspace_id = $1 AND id = $2
     FOR UPDATE`,
    [workspaceId, saleId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    throw new SaleError("sale was not found");
  }
  return row;
}

function isBillingStatus(value: string): value is BillingStatus {
  return (BILLING_STATUSES as readonly string[]).includes(value);
}

function invoiceTypeOf(value: string | null): InvoiceType | null {
  if (value === null) {
    return null;
  }
  if ((INVOICE_TYPES as readonly string[]).includes(value)) {
    return value as InvoiceType;
  }
  throw new SaleError("stored sale invoice type is not readable");
}

function prepareBilling(
  billingStatus: string,
  invoice: InvoiceDraft | undefined,
): { billingStatus: BillingStatus; invoice: InvoiceDraft | null } {
  if (!isBillingStatus(billingStatus)) {
    throw new CommandInputError("billingStatus must be pending_invoice, invoiced or no_invoice");
  }
  if (billingStatus !== "invoiced") {
    if (invoice !== undefined) {
      throw new CommandInputError("invoice data is only allowed when the sale is invoiced");
    }
    return { billingStatus, invoice: null };
  }
  if (invoice === undefined) {
    throw new CommandInputError(
      "an invoiced sale requires invoiceType, pointOfSale and invoiceNumber",
    );
  }
  return { billingStatus, invoice: prepareInvoice(invoice) };
}

function prepareInvoice(invoice: InvoiceDraft): InvoiceDraft {
  if (!(INVOICE_TYPES as readonly string[]).includes(invoice.invoiceType)) {
    throw new CommandInputError("invoiceType must be A, B or C");
  }
  if (
    !Number.isInteger(invoice.pointOfSale) ||
    invoice.pointOfSale < 1 ||
    invoice.pointOfSale > 99999
  ) {
    throw new CommandInputError("pointOfSale must be a whole number from 1 to 99999");
  }
  if (
    !Number.isInteger(invoice.invoiceNumber) ||
    invoice.invoiceNumber < 1 ||
    invoice.invoiceNumber > 99999999
  ) {
    throw new CommandInputError("invoiceNumber must be a whole number from 1 to 99999999");
  }
  if (invoice.cae !== undefined && !/^[0-9]{14}$/.test(invoice.cae)) {
    throw new CommandInputError("cae must have 14 digits");
  }
  return {
    invoiceType: invoice.invoiceType,
    pointOfSale: invoice.pointOfSale,
    invoiceNumber: invoice.invoiceNumber,
    ...(invoice.cae === undefined ? {} : { cae: invoice.cae }),
  };
}

function isStoredCommissionPercent(value: string | null): boolean {
  if (value === null) {
    return true;
  }
  return /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/.test(value);
}

function isDocumentedVatRate(value: string): boolean {
  return /^0\.210*$/.test(value);
}

function requireMinor(value: string): bigint {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new CommandInputError("netAmountMinor must be a positive integer minor amount");
  }
  const amount = BigInt(value);
  if (amount > MAX_MINOR) {
    throw new CommandInputError("netAmountMinor must fit a money amount");
  }
  return amount;
}

function requireDate(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new CommandInputError(`${field} must be an explicit calendar date`);
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new CommandInputError(`${field} must be an explicit calendar date`);
  }
  return value;
}

function requireDescription(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > MAX_DESCRIPTION) {
    throw new CommandInputError(
      `description is required and must be at most ${MAX_DESCRIPTION} characters`,
    );
  }
  return trimmed;
}

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}
