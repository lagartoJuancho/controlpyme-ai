/**
 * Sale proposal (D-STATE-002, D-DOM-004, ST-AI-001…004, D-AI-039, D-AI-040).
 *
 * A seller or an admin records the sale that was closed. That record is a
 * proposal, not a sale: it stores the net and does not calculate VAT or open a
 * receivable. An admin may correct it by adding a version. Confirming the
 * current version creates the official sale. Rejecting it keeps the proposal
 * and creates nothing official. An older version cannot be confirmed.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { writeConfirmedSale, type ConfirmedSale } from "./confirmed-sale.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_DESCRIPTION = 500;

export class SaleProposalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaleProposalError";
  }
}

export type SaleProposalStatus =
  "pending_review" | "accepted" | "corrected_and_accepted" | "rejected";

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export type SaleProposalDraft = {
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly dueDate: string;
  readonly expectedCashDate: string;
  readonly currency: string;
  readonly netAmountMinor: string;
};

export type SaleProposalSubmission = CommandIdentity &
  SaleProposalDraft & {
    readonly proposalId: string;
  };

export type SaleProposalCorrection = CommandIdentity &
  SaleProposalDraft & {
    readonly proposalId: string;
    readonly expectedVersion: number;
  };

export type SaleProposalResolution = CommandIdentity & {
  readonly proposalId: string;
  readonly expectedVersion: number;
};

export type SaleProposal = SaleProposalDraft & {
  readonly proposalId: string;
  readonly status: SaleProposalStatus;
  readonly currentVersion: number;
  readonly confirmedSaleId: string | null;
  readonly createdByUserId: string;
};

export type ConfirmedSaleProposal = {
  readonly proposal: SaleProposal;
  readonly sale: ConfirmedSale;
};

type VersionRow = {
  customer_party_id: string;
  seller_party_id: string;
  description: string;
  sale_date: string;
  due_date: string;
  expected_cash_date: string;
  currency: string;
  net_amount_minor: string;
};

export async function submitSaleProposal(
  pool: pg.Pool,
  input: SaleProposalSubmission,
): Promise<CommandSuccess<SaleProposal>> {
  const actorId = requireActor(input.actorId);
  const draft = normalizeDraft(input);
  const proposalId = requireToken(input.proposalId, "proposalId");
  return executeCommand(
    pool,
    command(input, actorId, "sales.sale_proposal", "sales.sale_proposal.submit", proposalId, {
      proposalId,
      ...publicDraft(draft),
    }),
    async (client) => {
      const role = await activeRole(client, input.workspaceId, actorId, ["ADMIN", "SELLER"]);
      if (role === "SELLER") {
        const sellerPartyId = await sellerPartyForUser(client, input.workspaceId, actorId);
        if (sellerPartyId !== draft.sellerPartyId) {
          throw new SaleProposalError("a seller can submit only that seller's sale");
        }
      }
      await assertParties(client, input.workspaceId, draft.customerPartyId, draft.sellerPartyId);
      await client.query(
        `INSERT INTO sales.sale_proposal (
           workspace_id, id, status, current_version, confirmed_sale_id, created_by_user_id
         ) VALUES ($1, $2, 'pending_review', 1, NULL, $3)`,
        [input.workspaceId, proposalId, actorId],
      );
      await insertVersion(client, input.workspaceId, proposalId, 1, actorId, draft);
      return proposalView(proposalId, "pending_review", 1, null, actorId, draft);
    },
  );
}

export async function correctSaleProposal(
  pool: pg.Pool,
  input: SaleProposalCorrection,
): Promise<CommandSuccess<SaleProposal>> {
  const actorId = requireActor(input.actorId);
  const draft = normalizeDraft(input);
  const proposalId = requireToken(input.proposalId, "proposalId");
  const expectedVersion = requireVersion(input.expectedVersion);
  return executeCommand(
    pool,
    command(
      input,
      actorId,
      "sales.sale_proposal.correction",
      "sales.sale_proposal.correct",
      proposalId,
      { proposalId, expectedVersion, ...publicDraft(draft) },
    ),
    async (client) => {
      await activeRole(client, input.workspaceId, actorId, ["ADMIN"]);
      const current = await lockPending(client, input.workspaceId, proposalId, expectedVersion);
      await assertParties(client, input.workspaceId, draft.customerPartyId, draft.sellerPartyId);
      const nextVersion = current.currentVersion + 1;
      await insertVersion(client, input.workspaceId, proposalId, nextVersion, actorId, draft);
      await client.query(
        `UPDATE sales.sale_proposal
         SET current_version = $3
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, proposalId, nextVersion],
      );
      return proposalView(
        proposalId,
        "pending_review",
        nextVersion,
        null,
        current.createdByUserId,
        draft,
      );
    },
  );
}

export async function confirmSaleProposal(
  pool: pg.Pool,
  input: SaleProposalResolution,
): Promise<CommandSuccess<ConfirmedSaleProposal>> {
  const actorId = requireActor(input.actorId);
  const proposalId = requireToken(input.proposalId, "proposalId");
  const expectedVersion = requireVersion(input.expectedVersion);
  return executeCommand(
    pool,
    command(
      input,
      actorId,
      "sales.sale_proposal.confirmation",
      "sales.sale_proposal.confirm",
      proposalId,
      { proposalId, expectedVersion },
    ),
    async (client) => {
      await activeRole(client, input.workspaceId, actorId, ["ADMIN"]);
      const current = await lockPending(client, input.workspaceId, proposalId, expectedVersion);
      const version = await readVersion(
        client,
        input.workspaceId,
        proposalId,
        current.currentVersion,
      );
      const sale = await writeConfirmedSale(client, {
        workspaceId: input.workspaceId,
        saleId: randomUUID(),
        customerPartyId: version.customerPartyId,
        sellerPartyId: version.sellerPartyId,
        description: version.description,
        saleDate: version.saleDate,
        dueDate: version.dueDate,
        expectedCashDate: version.expectedCashDate,
        currency: version.currency,
        net: version.net,
        billingStatus: "pending_invoice",
        invoice: null,
      });
      const status: SaleProposalStatus =
        current.currentVersion === 1 ? "accepted" : "corrected_and_accepted";
      await client.query(
        `UPDATE sales.sale_proposal
         SET status = $3, confirmed_sale_id = $4
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, proposalId, status, sale.saleId],
      );
      return {
        proposal: proposalView(
          proposalId,
          status,
          current.currentVersion,
          sale.saleId,
          current.createdByUserId,
          {
            customerPartyId: version.customerPartyId,
            sellerPartyId: version.sellerPartyId,
            description: version.description,
            saleDate: version.saleDate,
            dueDate: version.dueDate,
            expectedCashDate: version.expectedCashDate,
            currency: version.currency,
            net: version.net,
          },
        ),
        sale,
      };
    },
  );
}

export async function rejectSaleProposal(
  pool: pg.Pool,
  input: SaleProposalResolution,
): Promise<CommandSuccess<SaleProposal>> {
  const actorId = requireActor(input.actorId);
  const proposalId = requireToken(input.proposalId, "proposalId");
  const expectedVersion = requireVersion(input.expectedVersion);
  return executeCommand(
    pool,
    command(
      input,
      actorId,
      "sales.sale_proposal.rejection",
      "sales.sale_proposal.reject",
      proposalId,
      { proposalId, expectedVersion },
    ),
    async (client) => {
      await activeRole(client, input.workspaceId, actorId, ["ADMIN"]);
      const current = await lockPending(client, input.workspaceId, proposalId, expectedVersion);
      const version = await readVersion(
        client,
        input.workspaceId,
        proposalId,
        current.currentVersion,
      );
      await client.query(
        `UPDATE sales.sale_proposal
         SET status = 'rejected'
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, proposalId],
      );
      return proposalView(
        proposalId,
        "rejected",
        current.currentVersion,
        null,
        current.createdByUserId,
        {
          customerPartyId: version.customerPartyId,
          sellerPartyId: version.sellerPartyId,
          description: version.description,
          saleDate: version.saleDate,
          dueDate: version.dueDate,
          expectedCashDate: version.expectedCashDate,
          currency: version.currency,
          net: version.net,
        },
      );
    },
  );
}

export async function listPendingSaleProposals(
  pool: pg.Pool,
  workspaceId: string,
  actorId: string,
): Promise<readonly SaleProposal[]> {
  const workspace = requireToken(workspaceId, "workspaceId");
  const actor = requireToken(actorId, "actorId");
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: workspace, actorId: actor }, readOnly: true },
    async (client) => {
      const role = await activeRole(client, workspace, actor, [
        "ADMIN",
        "OPERATOR",
        "OWNER",
        "SELLER",
      ]);
      const sellerPartyId =
        role === "SELLER" ? await sellerPartyForUser(client, workspace, actor) : null;
      const result = await client.query<
        VersionRow & {
          id: string;
          current_version: string;
          created_by_user_id: string;
        }
      >(
        `SELECT proposal.id::text AS id,
                proposal.current_version::text AS current_version,
                proposal.created_by_user_id::text AS created_by_user_id,
                version.customer_party_id::text AS customer_party_id,
                version.seller_party_id::text AS seller_party_id,
                version.description,
                version.sale_date::text AS sale_date,
                version.due_date::text AS due_date,
                version.expected_cash_date::text AS expected_cash_date,
                version.currency,
                version.net_amount_minor::text AS net_amount_minor
         FROM sales.sale_proposal AS proposal
         JOIN sales.sale_proposal_version AS version
           ON version.workspace_id = proposal.workspace_id
          AND version.proposal_id = proposal.id
          AND version.version = proposal.current_version
         WHERE proposal.workspace_id = $1
           AND proposal.status = 'pending_review'
           AND ($2::uuid IS NULL OR version.seller_party_id = $2)
         ORDER BY proposal.created_at, proposal.id`,
        [workspace, sellerPartyId],
      );
      return result.rows.map((row) =>
        proposalView(
          row.id,
          "pending_review",
          Number(row.current_version),
          null,
          row.created_by_user_id,
          {
            customerPartyId: row.customer_party_id,
            sellerPartyId: row.seller_party_id,
            description: row.description,
            saleDate: row.sale_date,
            dueDate: row.due_date,
            expectedCashDate: row.expected_cash_date,
            currency: row.currency.trim(),
            net: BigInt(row.net_amount_minor),
          },
        ),
      );
    },
  );
}

type NormalizedDraft = Omit<SaleProposalDraft, "netAmountMinor" | "currency"> & {
  readonly currency: string;
  readonly net: bigint;
};

function normalizeDraft(input: SaleProposalDraft): NormalizedDraft {
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  return {
    customerPartyId: requireToken(input.customerPartyId, "customerPartyId"),
    sellerPartyId: requireToken(input.sellerPartyId, "sellerPartyId"),
    description: requireDescription(input.description),
    saleDate: requireDate(input.saleDate, "saleDate"),
    dueDate: requireDate(input.dueDate, "dueDate"),
    expectedCashDate: requireDate(input.expectedCashDate, "expectedCashDate"),
    currency,
    net: requireMinor(input.netAmountMinor),
  };
}

function publicDraft(draft: NormalizedDraft): SaleProposalDraft {
  return {
    customerPartyId: draft.customerPartyId,
    sellerPartyId: draft.sellerPartyId,
    description: draft.description,
    saleDate: draft.saleDate,
    dueDate: draft.dueDate,
    expectedCashDate: draft.expectedCashDate,
    currency: draft.currency,
    netAmountMinor: draft.net.toString(),
  };
}

function command(
  input: CommandIdentity,
  actorId: string,
  scope: string,
  action: string,
  proposalId: string,
  payload: unknown,
) {
  return {
    workspaceId: input.workspaceId,
    actorId,
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    scope,
    action,
    subjectType: "sale_proposal",
    subjectId: proposalId,
    outboxType: action,
    payload,
  };
}

async function activeRole(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  allowed: readonly string[],
): Promise<string> {
  const actor = await client.query<{ role: string }>(
    `SELECT role::text AS role
     FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, allowed],
  );
  const role = actor.rows[0]?.role;
  if ((actor.rowCount ?? 0) !== 1 || role === undefined || !allowed.includes(role)) {
    throw new SaleProposalError("this sale proposal action is not allowed for the actor");
  }
  return role;
}

async function sellerPartyForUser(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
): Promise<string> {
  const seller = await client.query<{ party_id: string }>(
    `SELECT party_id::text AS party_id
     FROM parties.seller
     WHERE workspace_id = $1 AND user_id = $2`,
    [workspaceId, actorId],
  );
  const partyId = seller.rows[0]?.party_id;
  if ((seller.rowCount ?? 0) !== 1 || partyId === undefined) {
    throw new SaleProposalError("the seller has no single active association in this workspace");
  }
  return partyId;
}

async function assertParties(
  client: pg.PoolClient,
  workspaceId: string,
  customerPartyId: string,
  sellerPartyId: string,
): Promise<void> {
  const customer = await client.query(
    `SELECT 1
     FROM parties.customer AS customer
     JOIN parties.party AS party
       ON party.workspace_id = customer.workspace_id AND party.id = customer.party_id
     WHERE customer.workspace_id = $1 AND customer.party_id = $2 AND party.status = 'active'`,
    [workspaceId, customerPartyId],
  );
  if ((customer.rowCount ?? 0) !== 1) {
    throw new SaleProposalError("customer must be an active customer in this workspace");
  }
  const seller = await client.query(
    `SELECT 1
     FROM parties.seller AS seller
     JOIN parties.party AS party
       ON party.workspace_id = seller.workspace_id AND party.id = seller.party_id
     WHERE seller.workspace_id = $1 AND seller.party_id = $2 AND party.status = 'active'`,
    [workspaceId, sellerPartyId],
  );
  if ((seller.rowCount ?? 0) !== 1) {
    throw new SaleProposalError("seller must be an active seller in this workspace");
  }
}

async function lockPending(
  client: pg.PoolClient,
  workspaceId: string,
  proposalId: string,
  expectedVersion: number,
): Promise<{ currentVersion: number; createdByUserId: string }> {
  const locked = await client.query<{
    current_version: string;
    status: string;
    created_by_user_id: string;
  }>(
    `SELECT current_version::text AS current_version,
            status,
            created_by_user_id::text AS created_by_user_id
     FROM sales.sale_proposal
     WHERE workspace_id = $1 AND id = $2
     FOR UPDATE`,
    [workspaceId, proposalId],
  );
  const row = locked.rows[0];
  if ((locked.rowCount ?? 0) !== 1 || row === undefined) {
    throw new SaleProposalError("sale proposal was not found in this workspace");
  }
  if (row.status !== "pending_review") {
    throw new SaleProposalError("only a proposal pending review can change");
  }
  const currentVersion = Number(row.current_version);
  if (currentVersion !== expectedVersion) {
    throw new SaleProposalError("only the current proposal version can change");
  }
  return { currentVersion, createdByUserId: row.created_by_user_id };
}

async function readVersion(
  client: pg.PoolClient,
  workspaceId: string,
  proposalId: string,
  version: number,
): Promise<NormalizedDraft> {
  const result = await client.query<VersionRow>(
    `SELECT customer_party_id::text AS customer_party_id,
            seller_party_id::text AS seller_party_id,
            description,
            sale_date::text AS sale_date,
            due_date::text AS due_date,
            expected_cash_date::text AS expected_cash_date,
            currency,
            net_amount_minor::text AS net_amount_minor
     FROM sales.sale_proposal_version
     WHERE workspace_id = $1 AND proposal_id = $2 AND version = $3`,
    [workspaceId, proposalId, version],
  );
  const row = result.rows[0];
  if ((result.rowCount ?? 0) !== 1 || row === undefined) {
    throw new SaleProposalError("the proposal version was not found");
  }
  return {
    customerPartyId: row.customer_party_id,
    sellerPartyId: row.seller_party_id,
    description: row.description,
    saleDate: row.sale_date,
    dueDate: row.due_date,
    expectedCashDate: row.expected_cash_date,
    currency: row.currency.trim(),
    net: BigInt(row.net_amount_minor),
  };
}

async function insertVersion(
  client: pg.PoolClient,
  workspaceId: string,
  proposalId: string,
  version: number,
  actorId: string,
  draft: NormalizedDraft,
): Promise<void> {
  await client.query(
    `INSERT INTO sales.sale_proposal_version (
       workspace_id, proposal_id, version, customer_party_id, seller_party_id, description,
       sale_date, due_date, expected_cash_date, currency, net_amount_minor, actor_user_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      workspaceId,
      proposalId,
      version,
      draft.customerPartyId,
      draft.sellerPartyId,
      draft.description,
      draft.saleDate,
      draft.dueDate,
      draft.expectedCashDate,
      draft.currency,
      draft.net.toString(),
      actorId,
    ],
  );
}

function proposalView(
  proposalId: string,
  status: SaleProposalStatus,
  currentVersion: number,
  confirmedSaleId: string | null,
  createdByUserId: string,
  draft: NormalizedDraft,
): SaleProposal {
  return {
    proposalId,
    status,
    currentVersion,
    confirmedSaleId,
    createdByUserId,
    customerPartyId: draft.customerPartyId,
    sellerPartyId: draft.sellerPartyId,
    description: draft.description,
    saleDate: draft.saleDate,
    dueDate: draft.dueDate,
    expectedCashDate: draft.expectedCashDate,
    currency: draft.currency,
    netAmountMinor: draft.net.toString(),
  };
}

function requireActor(actorId: string | undefined): string {
  if (actorId === undefined) {
    throw new CommandInputError("actorId is required");
  }
  return requireToken(actorId, "actorId");
}

function requireVersion(value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new CommandInputError("expectedVersion must be the current proposal version");
  }
  return value;
}

function requireToken(value: string, field: string): string {
  const token = value.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
    throw new CommandInputError(`${field} must be a uuid`);
  }
  return token.toLowerCase();
}

function requireDescription(value: string): string {
  const description = value.trim();
  if (description.length === 0 || description.length > MAX_DESCRIPTION) {
    throw new CommandInputError("description must be present and at most 500 characters");
  }
  return description;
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
