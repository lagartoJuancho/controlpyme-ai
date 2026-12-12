/**
 * Read models for the operating catalogs (customers, sellers, suppliers,
 * accounts, balances, consolidated cash, confirmed sales and expenses)
 * and the commands those screens already use.
 *
 * Workspace id comes from the caller, which must already be the authorized
 * ActorContext (INV-SEC-033). Each read runs in a read-only TenantDbContext.
 * Balances are the same confirmed-movement sum as the cash commands.
 */
import { join } from "node:path";
import pg from "pg";
import {
  listCashbook,
  listCollections,
  listCommissionPayments,
  listExpensePayments,
  type CashbookMovement,
  type ListedCollection,
  type ListedCommissionPaymentRow,
  type ListedExpensePayment,
} from "./activity-lists.js";
import type { CommandSuccess } from "./command-runtime.js";
import {
  readOperationalDashboard,
  type OperationalDashboard,
  type OperationalDashboardQuery,
} from "./dashboard.js";
import {
  readMonthEndDashboard,
  type MonthEndDashboard,
  type MonthEndDashboardQuery,
} from "./month-end-dashboard.js";
import {
  readConsolidatedCash,
  recordCollection as recordCollectionCommand,
  voidChatCollection as voidChatCollectionCommand,
  type ChatCollectionVoid,
  type VoidedChatCollection,
  type CollectionRecording,
  type RecordedCollection,
} from "./collection.js";
import {
  bounceReceivedCheck as bounceReceivedCheckCommand,
  clearReceivedCheck as clearReceivedCheckCommand,
  depositReceivedCheck as depositReceivedCheckCommand,
  listReceivedChecks as listReceivedChecksQuery,
  type BouncedCheck,
  type CheckBounce,
  type CheckClearance,
  type CheckDeposit,
  type CheckStatus,
  type ClearedCheck,
  type DepositedCheck,
  type ListedReceivedCheck,
} from "./received-check.js";
import {
  confirmSale as confirmSaleCommand,
  correctConfirmedSale as correctConfirmedSaleCommand,
  changeSaleBillingStatus as changeSaleBillingStatusCommand,
  invoiceConfirmedSale as invoiceConfirmedSaleCommand,
  listConfirmedSales as listConfirmedSalesQuery,
  listPendingInvoiceSales as listPendingInvoiceSalesQuery,
  readConfirmedSale as readConfirmedSaleQuery,
  revertSaleInvoice as revertSaleInvoiceCommand,
  type PendingInvoiceSale,
  type SaleBillingChange,
  type SaleInvoiceRevert,
  voidConfirmedSale as voidConfirmedSaleCommand,
  type ConfirmedSale,
  type SaleChange,
  type SaleConfirmation,
  type SaleCorrection,
  type SaleInvoicing,
} from "./confirmed-sale.js";
import {
  createRecurringExpenseTemplate as createRecurringExpenseTemplateCommand,
  listRecurringExpenseTemplates as listRecurringExpenseTemplatesQuery,
  readMonthlyRecurringExpenses as readMonthlyRecurringExpensesQuery,
  updateRecurringExpenseTemplate as updateRecurringExpenseTemplateCommand,
  type MonthlyRecurringExpenses,
  type RecurringExpenseTemplate,
  type RecurringExpenseTemplateCreation,
  type RecurringExpenseTemplateUpdate,
} from "./recurring-expense.js";
import {
  confirmSaleProposal as confirmSaleProposalCommand,
  correctSaleProposal as correctSaleProposalCommand,
  listPendingSaleProposals as listPendingSaleProposalsQuery,
  rejectSaleProposal as rejectSaleProposalCommand,
  submitSaleProposal as submitSaleProposalCommand,
  type ConfirmedSaleProposal,
  type SaleProposal,
  type SaleProposalCorrection,
  type SaleProposalResolution,
  type SaleProposalSubmission,
} from "./sale-proposal.js";
import {
  openFinancialAccount as openFinancialAccountCommand,
  readCompanyProfile,
  readSellerAssociation,
  registerParty as registerPartyCommand,
  updateCompanyProfile,
  type CompanyProfile,
  type CompanyProfileUpdate,
  type FinancialAccountOpening,
  type FinancialAccountRecord,
  type PartyRecord,
  type PartyRegistration,
  type SellerAssociation,
} from "./master-data.js";
import {
  confirmExpense as confirmExpenseCommand,
  voidChatExpense as voidChatExpenseCommand,
  markExpenseFixed as markExpenseFixedCommand,
  type ChatExpenseVoid,
  type ExpenseFixedMarking,
  type MarkedFixedExpense,
  type VoidedChatExpense,
  listConfirmedExpenses as listConfirmedExpensesQuery,
  type ConfirmedExpense,
  type ExpenseConfirmation,
} from "./expense.js";
import {
  recordPayment as recordPaymentCommand,
  type PaymentRecording,
  type RecordedPayment,
} from "./payment.js";
import {
  discardDocumentReview as discardDocumentReviewCommand,
  linkDocumentReview as linkDocumentReviewCommand,
  unlinkDocumentFromSale as unlinkDocumentFromSaleCommand,
  type DocumentUnlinking,
  type UnlinkedDocument,
  listDocuments as listDocumentsQuery,
  listPendingDocumentReviews as listPendingDocumentReviewsQuery,
  readDocumentFile as readDocumentFileQuery,
  receiveDocument as receiveDocumentCommand,
  type DiscardedDocumentReview,
  type DocumentDiscard,
  type DocumentLinking,
  type DocumentReception,
  type LinkedDocumentReview,
  type ListedDocument,
  type PendingDocumentReview,
  type ReceivedDocument,
  type StoredDocumentFile,
} from "./document-intake.js";
import {
  claimDocumentExtraction,
  reprocessDocument as reprocessDocumentCommand,
  saveDocumentExtraction,
  type ClaimedDocument,
  type DocumentReprocess,
  type ExtractionDraft,
  type RequeuedExtraction,
  type SavedExtraction,
} from "./document-extraction-store.js";
import {
  consumeTelegramLinkCode,
  issueTelegramLinkCode,
  messagingUpdateOutcome,
  readTelegramLinkStatus,
  rememberMessagingUpdate,
  resolveTelegramSender,
  revokeTelegramLink,
  type IssuedTelegramLinkCode,
  type MessagingOutcome,
  type ResolvedTelegramSender,
  type TelegramLinkStatus,
} from "./messaging-store.js";
import {
  readDocumentTriage,
  setDocumentDirection,
  type DocumentDirectionChange,
  type DocumentTriage,
} from "./document-triage.js";
import {
  cancelActiveConversation,
  openConversation,
  readActiveConversation,
  readChatContext,
  readConversation,
  readUserChat,
  saveConversation,
  type ChatContext,
  type Conversation,
  type ConversationPatch,
  type UserChat,
} from "./messaging-conversation.js";
import { LocalDiskBlobStore, type BlobStore } from "./storage.js";
import {
  listAccountTransfers as listAccountTransfersQuery,
  listOpeningBalances as listOpeningBalancesQuery,
  listPartnerReimbursements as listPartnerReimbursementsQuery,
  listPartnerWithdrawals as listPartnerWithdrawalsQuery,
  readPartnerDebts as readPartnerDebtsQuery,
  recordAccountTransfer as recordAccountTransferCommand,
  recordOpeningBalance as recordOpeningBalanceCommand,
  recordPartnerReimbursement as recordPartnerReimbursementCommand,
  recordPartnerWithdrawal as recordPartnerWithdrawalCommand,
  type AccountTransferRecording,
  type ListedAccountTransfer,
  type ListedOpeningBalance,
  type ListedPartnerReimbursement,
  type ListedPartnerWithdrawal,
  type OpeningBalanceRecording,
  type PartnerDebtSummary,
  type PartnerReimbursementRecording,
  type PartnerWithdrawalRecording,
  type RecordedAccountTransfer,
  type RecordedOpeningBalance,
  type RecordedPartnerReimbursement,
  type RecordedPartnerWithdrawal,
} from "./treasury-position.js";
import {
  listSaleCommissions as listSaleCommissionsQuery,
  listSellerCommissionRates as listSellerCommissionRatesQuery,
  recordCommissionPayment as recordCommissionPaymentCommand,
  setSellerCommissionRate as setSellerCommissionRateCommand,
  type CommissionPaymentRecording,
  type ListedSaleCommission,
  type RecordedCommissionPayment,
  type SellerCommissionRate,
  type SellerCommissionRateChange,
} from "./commission.js";
import { withTenantDbContext } from "./tenant-db-context.js";

export class CatalogReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogReadError";
  }
}

export type CatalogParty = {
  readonly partyId: string;
  readonly displayName: string;
  readonly taxId: string | null;
  readonly status: "active" | "inactive";
};

export type CatalogSeller = CatalogParty & {
  readonly userId: string | null;
};

export type CatalogAccount = {
  readonly accountId: string;
  readonly name: string;
  readonly kind: "bank" | "cash" | "canje";
  readonly currency: string;
  readonly includedInCash: boolean;
  readonly movesCash: boolean;
  readonly status: "active" | "inactive";
};

export type CatalogBalance = {
  readonly accountId: string;
  readonly balanceMinor: string;
};

export type CatalogRead = {
  listCustomers(workspaceId: string): Promise<CatalogParty[]>;
  listSellers(workspaceId: string): Promise<CatalogSeller[]>;
  listSuppliers(workspaceId: string): Promise<CatalogParty[]>;
  listAccounts(workspaceId: string): Promise<CatalogAccount[]>;
  listBalances(workspaceId: string): Promise<CatalogBalance[]>;
  readConsolidatedCash(workspaceId: string): Promise<string>;
  readOperationalDashboard(query: OperationalDashboardQuery): Promise<OperationalDashboard>;
  readMonthEndDashboard(query: MonthEndDashboardQuery): Promise<MonthEndDashboard>;
  resolveSeller(workspaceId: string, userId: string): Promise<SellerAssociation>;
  registerParty(input: PartyRegistration): Promise<CommandSuccess<PartyRecord>>;
  openFinancialAccount(
    input: FinancialAccountOpening,
  ): Promise<CommandSuccess<FinancialAccountRecord>>;
  listConfirmedSales(
    workspaceId: string,
    actorId: string,
    range?: { year: number | null; month: number | null },
  ): Promise<readonly ConfirmedSale[]>;
  confirmSale(input: SaleConfirmation): Promise<CommandSuccess<ConfirmedSale>>;
  correctConfirmedSale(input: SaleCorrection): Promise<CommandSuccess<SaleChange>>;
  invoiceConfirmedSale(input: SaleInvoicing): Promise<CommandSuccess<ConfirmedSale>>;
  changeSaleBillingStatus(input: SaleBillingChange): Promise<CommandSuccess<ConfirmedSale>>;
  revertSaleInvoice(input: SaleInvoiceRevert): Promise<CommandSuccess<ConfirmedSale>>;
  listPendingInvoiceSales(
    workspaceId: string,
    actorId?: string,
  ): Promise<readonly PendingInvoiceSale[]>;
  listRecurringExpenseTemplates(
    workspaceId: string,
    actorId?: string,
  ): Promise<readonly RecurringExpenseTemplate[]>;
  createRecurringExpenseTemplate(
    input: RecurringExpenseTemplateCreation,
  ): Promise<CommandSuccess<RecurringExpenseTemplate>>;
  updateRecurringExpenseTemplate(
    input: RecurringExpenseTemplateUpdate,
  ): Promise<CommandSuccess<RecurringExpenseTemplate>>;
  readMonthlyRecurringExpenses(
    workspaceId: string,
    range: { year: number; month: number },
    actorId?: string,
  ): Promise<MonthlyRecurringExpenses>;
  voidConfirmedSale(input: {
    readonly workspaceId: string;
    readonly actorId?: string;
    readonly idempotencyKey: string;
    readonly commandId: string;
    readonly correlationId: string;
    readonly causationId?: string;
    readonly saleId: string;
    readonly reason?: string;
    readonly actorRoles?: readonly string[];
  }): Promise<CommandSuccess<SaleChange>>;
  recordCollection(input: CollectionRecording): Promise<CommandSuccess<RecordedCollection>>;
  voidChatCollection(input: ChatCollectionVoid): Promise<CommandSuccess<VoidedChatCollection>>;
  listCollections(
    workspaceId: string,
    sellerPartyId: string | null,
    range?: { year: number | null; month: number | null },
  ): Promise<ListedCollection[]>;
  listExpensePayments(workspaceId: string): Promise<ListedExpensePayment[]>;
  listCommissionPayments(
    workspaceId: string,
    sellerPartyId: string | null,
  ): Promise<ListedCommissionPaymentRow[]>;
  listCashbook(
    workspaceId: string,
    query: { accountId: string | null; from: string | null; to: string | null },
  ): Promise<CashbookMovement[]>;
  listReceivedChecks(
    workspaceId: string,
    sellerPartyId: string | null,
    status: CheckStatus | null,
  ): Promise<readonly ListedReceivedCheck[]>;
  depositReceivedCheck(input: CheckDeposit): Promise<CommandSuccess<DepositedCheck>>;
  clearReceivedCheck(input: CheckClearance): Promise<CommandSuccess<ClearedCheck>>;
  bounceReceivedCheck(input: CheckBounce): Promise<CommandSuccess<BouncedCheck>>;
  listPendingSaleProposals(workspaceId: string, actorId: string): Promise<readonly SaleProposal[]>;
  submitSaleProposal(input: SaleProposalSubmission): Promise<CommandSuccess<SaleProposal>>;
  correctSaleProposal(input: SaleProposalCorrection): Promise<CommandSuccess<SaleProposal>>;
  confirmSaleProposal(
    input: SaleProposalResolution,
  ): Promise<CommandSuccess<ConfirmedSaleProposal>>;
  rejectSaleProposal(input: SaleProposalResolution): Promise<CommandSuccess<SaleProposal>>;
  listConfirmedExpenses(workspaceId: string, actorId: string): Promise<readonly ConfirmedExpense[]>;
  confirmExpense(input: ExpenseConfirmation): Promise<CommandSuccess<ConfirmedExpense>>;
  recordPayment(input: PaymentRecording): Promise<CommandSuccess<RecordedPayment>>;
  voidChatExpense(input: ChatExpenseVoid): Promise<CommandSuccess<VoidedChatExpense>>;
  markExpenseFixed(input: ExpenseFixedMarking): Promise<CommandSuccess<MarkedFixedExpense>>;
  listPartners(workspaceId: string): Promise<CatalogParty[]>;
  readCompanyProfile(workspaceId: string): Promise<CompanyProfile | null>;
  updateCompanyProfile(input: CompanyProfileUpdate): Promise<CommandSuccess<CompanyProfile>>;
  listOpeningBalances(workspaceId: string): Promise<readonly ListedOpeningBalance[]>;
  listPartnerWithdrawals(workspaceId: string): Promise<readonly ListedPartnerWithdrawal[]>;
  listPartnerReimbursements(workspaceId: string): Promise<readonly ListedPartnerReimbursement[]>;
  readPartnerDebts(workspaceId: string): Promise<PartnerDebtSummary>;
  recordPartnerReimbursement(
    input: PartnerReimbursementRecording,
  ): Promise<CommandSuccess<RecordedPartnerReimbursement>>;
  listAccountTransfers(workspaceId: string): Promise<readonly ListedAccountTransfer[]>;
  recordOpeningBalance(
    input: OpeningBalanceRecording,
  ): Promise<CommandSuccess<RecordedOpeningBalance>>;
  recordPartnerWithdrawal(
    input: PartnerWithdrawalRecording,
  ): Promise<CommandSuccess<RecordedPartnerWithdrawal>>;
  recordAccountTransfer(
    input: AccountTransferRecording,
  ): Promise<CommandSuccess<RecordedAccountTransfer>>;
  listSellerCommissionRates(
    workspaceId: string,
    sellerPartyId: string | null,
  ): Promise<readonly SellerCommissionRate[]>;
  setSellerCommissionRate(
    input: SellerCommissionRateChange,
  ): Promise<CommandSuccess<SellerCommissionRate>>;
  listSaleCommissions(
    workspaceId: string,
    sellerPartyId: string | null,
  ): Promise<readonly ListedSaleCommission[]>;
  recordCommissionPayment(
    input: CommissionPaymentRecording,
  ): Promise<CommandSuccess<RecordedCommissionPayment>>;
  listDocuments(workspaceId: string, actorUserId: string | null): Promise<ListedDocument[]>;
  readDocumentFile(
    workspaceId: string,
    documentId: string,
    actorUserId: string | null,
  ): Promise<StoredDocumentFile>;
  receiveDocument(
    input: Omit<DocumentReception, "storage">,
  ): Promise<CommandSuccess<ReceivedDocument>>;
  listPendingDocumentReviews(workspaceId: string): Promise<PendingDocumentReview[]>;
  claimDocumentExtraction(): Promise<ClaimedDocument | null>;
  saveDocumentExtraction(input: {
    workspaceId: string;
    documentId: string;
    draft: ExtractionDraft;
  }): Promise<SavedExtraction>;
  reprocessDocument(input: DocumentReprocess): Promise<CommandSuccess<RequeuedExtraction>>;
  readTelegramLinkStatus(workspaceId: string, userId: string): Promise<TelegramLinkStatus>;
  issueTelegramLinkCode(workspaceId: string, userId: string): Promise<IssuedTelegramLinkCode>;
  revokeTelegramLink(workspaceId: string, userId: string): Promise<void>;
  messagingUpdateOutcome(
    channel: string,
    externalUpdateId: string,
  ): Promise<MessagingOutcome | null>;
  rememberMessagingUpdate(input: {
    channel: string;
    externalUpdateId: string;
    workspaceId: string | null;
    outcome: MessagingOutcome;
  }): Promise<MessagingOutcome>;
  consumeTelegramLinkCode(input: {
    code: string;
    externalUserId: string;
    externalUsername: string | null;
    externalUpdateId: string;
  }): Promise<MessagingOutcome>;
  resolveTelegramSender(externalUserId: string): Promise<ResolvedTelegramSender | null>;
  linkDocumentReview(input: DocumentLinking): Promise<CommandSuccess<LinkedDocumentReview>>;
  unlinkDocumentFromSale(input: DocumentUnlinking): Promise<CommandSuccess<UnlinkedDocument>>;
  readDocumentTriage(workspaceId: string, documentId: string): Promise<DocumentTriage | null>;
  setDocumentDirection(
    input: Parameters<typeof setDocumentDirection>[1],
  ): Promise<CommandSuccess<DocumentDirectionChange>>;
  readChatContext(externalUserId: string): Promise<ChatContext | null>;
  readActiveConversation(input: {
    workspaceId: string;
    externalChatId: string;
    now?: Date;
  }): Promise<Conversation | null>;
  readConversation(input: { workspaceId: string; id: string }): Promise<Conversation | null>;
  readUserChat(input: { workspaceId: string; userId: string }): Promise<UserChat | null>;
  readConfirmedSale(workspaceId: string, saleId: string, actorId?: string): Promise<ConfirmedSale>;
  openConversation(input: Parameters<typeof openConversation>[1]): Promise<Conversation>;
  saveConversation(input: {
    workspaceId: string;
    id: string;
    patch: ConversationPatch;
  }): Promise<Conversation>;
  cancelActiveConversation(input: { workspaceId: string; externalChatId: string }): Promise<void>;
  discardDocumentReview(input: DocumentDiscard): Promise<CommandSuccess<DiscardedDocumentReview>>;
  close(): Promise<void>;
};

type PartyRow = {
  party_id: string;
  display_name: string;
  tax_id: string | null;
  status: string;
};

type SellerRow = PartyRow & { user_id: string | null };

type AccountRow = {
  account_id: string;
  name: string;
  kind: string;
  currency: string;
  included_in_cash: boolean;
  moves_cash: boolean;
  status: string;
};

type BalanceRow = {
  account_id: string;
  balance_minor: string;
};

const PARTY_SQL = `SELECT party.id::text AS party_id, party.display_name, party.tax_id, party.status`;

export async function listCustomers(pool: pg.Pool, workspaceId: string): Promise<CatalogParty[]> {
  return readParties(
    pool,
    workspaceId,
    `${PARTY_SQL}
     FROM parties.customer AS role
     JOIN parties.party AS party
       ON party.workspace_id = role.workspace_id AND party.id = role.party_id
     WHERE role.workspace_id = $1
     ORDER BY party.display_name, party.id`,
  );
}

export async function listSellers(pool: pg.Pool, workspaceId: string): Promise<CatalogSeller[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<SellerRow>(
        `${PARTY_SQL}, role.user_id::text AS user_id
         FROM parties.seller AS role
         JOIN parties.party AS party
           ON party.workspace_id = role.workspace_id AND party.id = role.party_id
         WHERE role.workspace_id = $1
         ORDER BY party.display_name, party.id`,
        [workspaceId],
      );
      return result.rows.map(sellerFrom);
    },
  );
}

export async function listPartners(pool: pg.Pool, workspaceId: string): Promise<CatalogParty[]> {
  return readParties(
    pool,
    workspaceId,
    `${PARTY_SQL}
     FROM parties.partner AS role
     JOIN parties.party AS party
       ON party.workspace_id = role.workspace_id AND party.id = role.party_id
     WHERE role.workspace_id = $1
     ORDER BY party.display_name, party.id`,
  );
}

export async function listSuppliers(pool: pg.Pool, workspaceId: string): Promise<CatalogParty[]> {
  return readParties(
    pool,
    workspaceId,
    `${PARTY_SQL}
     FROM parties.supplier AS role
     JOIN parties.party AS party
       ON party.workspace_id = role.workspace_id AND party.id = role.party_id
     WHERE role.workspace_id = $1
     ORDER BY party.display_name, party.id`,
  );
}

export async function listAccounts(pool: pg.Pool, workspaceId: string): Promise<CatalogAccount[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<AccountRow>(
        `SELECT id::text AS account_id, name, kind, currency, included_in_cash, moves_cash, status
         FROM treasury.financial_account
         WHERE workspace_id = $1
         ORDER BY name, id`,
        [workspaceId],
      );
      return result.rows.map(accountFrom);
    },
  );
}

export async function listBalances(pool: pg.Pool, workspaceId: string): Promise<CatalogBalance[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<BalanceRow>(
        `SELECT account.id::text AS account_id,
                COALESCE(SUM(
                  CASE
                    WHEN movement.direction = 'in' THEN movement.amount_minor
                    ELSE -movement.amount_minor
                  END
                ), 0)::text AS balance_minor
         FROM treasury.financial_account AS account
         LEFT JOIN (
           SELECT workspace_id, financial_account_id, direction, amount_minor
           FROM treasury.cash_movement
           UNION ALL
           SELECT workspace_id, financial_account_id, direction, amount_minor
           FROM treasury.cash_position_movement
           UNION ALL
           SELECT workspace_id, financial_account_id, direction, amount_minor
           FROM treasury.commission_cash_movement
         ) AS movement
           ON movement.workspace_id = account.workspace_id
          AND movement.financial_account_id = account.id
         WHERE account.workspace_id = $1
         GROUP BY account.id
         ORDER BY account.id`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        accountId: row.account_id,
        balanceMinor: minorFrom(row.balance_minor),
      }));
    },
  );
}

export async function resolveSeller(
  pool: pg.Pool,
  workspaceId: string,
  userId: string,
): Promise<SellerAssociation> {
  return withTenantDbContext(pool, { tenantContext: { workspaceId }, readOnly: true }, (client) =>
    readSellerAssociation(client, workspaceId, userId),
  );
}

export function openCatalogRead(connectionString: string, storage?: BlobStore): CatalogRead {
  const pool = new pg.Pool({ connectionString });
  const blobs = storage ?? new LocalDiskBlobStore(join(process.cwd(), "data", "document-blobs"));
  return {
    listCustomers: (workspaceId) => listCustomers(pool, workspaceId),
    listSellers: (workspaceId) => listSellers(pool, workspaceId),
    listSuppliers: (workspaceId) => listSuppliers(pool, workspaceId),
    listPartners: (workspaceId) => listPartners(pool, workspaceId),
    readCompanyProfile: (workspaceId) => readCompanyProfile(pool, workspaceId),
    updateCompanyProfile: (input) => updateCompanyProfile(pool, input),
    listAccounts: (workspaceId) => listAccounts(pool, workspaceId),
    listBalances: (workspaceId) => listBalances(pool, workspaceId),
    readConsolidatedCash: (workspaceId) => readConsolidatedCash(pool, workspaceId),
    readOperationalDashboard: (query) => readOperationalDashboard(pool, query),
    readMonthEndDashboard: (query) => readMonthEndDashboard(pool, query),
    resolveSeller: (workspaceId, userId) => resolveSeller(pool, workspaceId, userId),
    registerParty: (input) => registerPartyCommand(pool, input),
    openFinancialAccount: (input) => openFinancialAccountCommand(pool, input),
    listConfirmedSales: (workspaceId, actorId, range) =>
      listConfirmedSalesQuery(pool, workspaceId, actorId, range),
    confirmSale: (input) => confirmSaleCommand(pool, input),
    correctConfirmedSale: (input) => correctConfirmedSaleCommand(pool, input),
    invoiceConfirmedSale: (input) => invoiceConfirmedSaleCommand(pool, input),
    changeSaleBillingStatus: (input) => changeSaleBillingStatusCommand(pool, input),
    revertSaleInvoice: (input) => revertSaleInvoiceCommand(pool, input),
    listPendingInvoiceSales: (workspaceId, actorId) =>
      listPendingInvoiceSalesQuery(pool, workspaceId, actorId),
    listRecurringExpenseTemplates: (workspaceId, actorId) =>
      listRecurringExpenseTemplatesQuery(pool, workspaceId, actorId),
    createRecurringExpenseTemplate: (input) => createRecurringExpenseTemplateCommand(pool, input),
    updateRecurringExpenseTemplate: (input) => updateRecurringExpenseTemplateCommand(pool, input),
    readMonthlyRecurringExpenses: (workspaceId, range, actorId) =>
      readMonthlyRecurringExpensesQuery(pool, workspaceId, range, actorId),
    voidConfirmedSale: (input) => voidConfirmedSaleCommand(pool, input),
    recordCollection: (input) => recordCollectionCommand(pool, input),
    voidChatCollection: (input) => voidChatCollectionCommand(pool, input),
    listCollections: (workspaceId, sellerPartyId, range) =>
      listCollections(pool, workspaceId, sellerPartyId, range),
    listExpensePayments: (workspaceId) => listExpensePayments(pool, workspaceId),
    listCommissionPayments: (workspaceId, sellerPartyId) =>
      listCommissionPayments(pool, workspaceId, sellerPartyId),
    listCashbook: (workspaceId, query) => listCashbook(pool, workspaceId, query),
    listReceivedChecks: (workspaceId, sellerPartyId, status) =>
      listReceivedChecksQuery(pool, workspaceId, sellerPartyId, status),
    depositReceivedCheck: (input) => depositReceivedCheckCommand(pool, input),
    clearReceivedCheck: (input) => clearReceivedCheckCommand(pool, input),
    bounceReceivedCheck: (input) => bounceReceivedCheckCommand(pool, input),
    listPendingSaleProposals: (workspaceId, actorId) =>
      listPendingSaleProposalsQuery(pool, workspaceId, actorId),
    submitSaleProposal: (input) => submitSaleProposalCommand(pool, input),
    correctSaleProposal: (input) => correctSaleProposalCommand(pool, input),
    confirmSaleProposal: (input) => confirmSaleProposalCommand(pool, input),
    rejectSaleProposal: (input) => rejectSaleProposalCommand(pool, input),
    listConfirmedExpenses: (workspaceId, actorId) =>
      listConfirmedExpensesQuery(pool, workspaceId, actorId),
    confirmExpense: (input) => confirmExpenseCommand(pool, input),
    recordPayment: (input) => recordPaymentCommand(pool, input),
    voidChatExpense: (input) => voidChatExpenseCommand(pool, input),
    markExpenseFixed: (input) => markExpenseFixedCommand(pool, input),
    listOpeningBalances: (workspaceId) => listOpeningBalancesQuery(pool, workspaceId),
    listPartnerWithdrawals: (workspaceId) => listPartnerWithdrawalsQuery(pool, workspaceId),
    listPartnerReimbursements: (workspaceId) => listPartnerReimbursementsQuery(pool, workspaceId),
    readPartnerDebts: (workspaceId) => readPartnerDebtsQuery(pool, workspaceId),
    recordPartnerReimbursement: (input) => recordPartnerReimbursementCommand(pool, input),
    listAccountTransfers: (workspaceId) => listAccountTransfersQuery(pool, workspaceId),
    recordOpeningBalance: (input) => recordOpeningBalanceCommand(pool, input),
    recordPartnerWithdrawal: (input) => recordPartnerWithdrawalCommand(pool, input),
    recordAccountTransfer: (input) => recordAccountTransferCommand(pool, input),
    listSellerCommissionRates: (workspaceId, sellerPartyId) =>
      listSellerCommissionRatesQuery(pool, workspaceId, sellerPartyId),
    setSellerCommissionRate: (input) => setSellerCommissionRateCommand(pool, input),
    listSaleCommissions: (workspaceId, sellerPartyId) =>
      listSaleCommissionsQuery(pool, workspaceId, sellerPartyId),
    recordCommissionPayment: (input) => recordCommissionPaymentCommand(pool, input),
    listDocuments: (workspaceId, actorUserId) => listDocumentsQuery(pool, workspaceId, actorUserId),
    readDocumentFile: (workspaceId, documentId, actorUserId) =>
      readDocumentFileQuery(pool, blobs, workspaceId, documentId, actorUserId),
    receiveDocument: (input) => receiveDocumentCommand(pool, { ...input, storage: blobs }),
    listPendingDocumentReviews: (workspaceId) => listPendingDocumentReviewsQuery(pool, workspaceId),
    claimDocumentExtraction: () => claimDocumentExtraction(pool),
    saveDocumentExtraction: (input) => saveDocumentExtraction(pool, input),
    reprocessDocument: (input) => reprocessDocumentCommand(pool, input),
    readTelegramLinkStatus: (workspaceId, userId) =>
      readTelegramLinkStatus(pool, workspaceId, userId),
    issueTelegramLinkCode: (workspaceId, userId) =>
      issueTelegramLinkCode(pool, workspaceId, userId),
    revokeTelegramLink: (workspaceId, userId) => revokeTelegramLink(pool, workspaceId, userId),
    messagingUpdateOutcome: (channel, externalUpdateId) =>
      messagingUpdateOutcome(pool, channel, externalUpdateId),
    rememberMessagingUpdate: (input) => rememberMessagingUpdate(pool, input),
    consumeTelegramLinkCode: (input) => consumeTelegramLinkCode(pool, input),
    resolveTelegramSender: (externalUserId) => resolveTelegramSender(pool, externalUserId),
    linkDocumentReview: (input) => linkDocumentReviewCommand(pool, input),
    unlinkDocumentFromSale: (input) => unlinkDocumentFromSaleCommand(pool, input),
    readDocumentTriage: (workspaceId, documentId) =>
      readDocumentTriage(pool, workspaceId, documentId),
    setDocumentDirection: (input) => setDocumentDirection(pool, input),
    readChatContext: (externalUserId) => readChatContext(pool, externalUserId),
    readActiveConversation: (input) => readActiveConversation(pool, input),
    readConversation: (input) => readConversation(pool, input),
    readUserChat: (input) => readUserChat(pool, input),
    readConfirmedSale: (workspaceId, saleId, actorId) =>
      readConfirmedSaleQuery(pool, workspaceId, saleId, actorId),
    openConversation: (input) => openConversation(pool, input),
    saveConversation: (input) => saveConversation(pool, input),
    cancelActiveConversation: (input) => cancelActiveConversation(pool, input),
    discardDocumentReview: (input) => discardDocumentReviewCommand(pool, input),
    close: () => pool.end(),
  };
}

async function readParties(
  pool: pg.Pool,
  workspaceId: string,
  sql: string,
): Promise<CatalogParty[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<PartyRow>(sql, [workspaceId]);
      return result.rows.map(partyFrom);
    },
  );
}

function partyFrom(row: PartyRow): CatalogParty {
  return {
    partyId: row.party_id,
    displayName: row.display_name,
    taxId: row.tax_id,
    status: statusFrom(row.status),
  };
}

function sellerFrom(row: SellerRow): CatalogSeller {
  return { ...partyFrom(row), userId: row.user_id };
}

function accountFrom(row: AccountRow): CatalogAccount {
  if (row.kind !== "bank" && row.kind !== "cash" && row.kind !== "canje") {
    throw new CatalogReadError("financial account kind is not readable");
  }
  const currency = row.currency.trim();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new CatalogReadError("financial account currency is not readable");
  }
  return {
    accountId: row.account_id,
    name: row.name,
    kind: row.kind,
    currency,
    includedInCash: row.included_in_cash,
    movesCash: row.moves_cash,
    status: statusFrom(row.status),
  };
}

function statusFrom(status: string): "active" | "inactive" {
  if (status === "active" || status === "inactive") {
    return status;
  }
  throw new CatalogReadError("catalog status is not readable");
}

function minorFrom(value: string): string {
  if (!/^-?\d+$/.test(value)) {
    throw new CatalogReadError("balance is not readable");
  }
  return value;
}
