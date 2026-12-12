import type { CatalogRead } from "@controlpyme/persistence";

/** Empty catalog for the test shell, which boots without PostgreSQL. */
export function createEmptyCatalog(): CatalogRead {
  return {
    listCustomers: async () => [],
    listSellers: async () => [],
    listSuppliers: async () => [],
    listPartners: async () => [],
    readCompanyProfile: async () => null,
    updateCompanyProfile: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listAccounts: async () => [],
    listBalances: async () => [],
    readConsolidatedCash: async () => "0",
    resolveSeller: async () => ({ outcome: "absent" }),
    registerParty: async () => {
      throw new Error("catalog writes are unavailable");
    },
    openFinancialAccount: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listConfirmedSales: async () => [],
    confirmSale: async () => {
      throw new Error("catalog writes are unavailable");
    },
    correctConfirmedSale: async () => {
      throw new Error("catalog writes are unavailable");
    },
    invoiceConfirmedSale: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listRecurringExpenseTemplates: async () => [],
    createRecurringExpenseTemplate: async () => {
      throw new Error("catalog writes are unavailable");
    },
    updateRecurringExpenseTemplate: async () => {
      throw new Error("catalog writes are unavailable");
    },
    readMonthlyRecurringExpenses: async (_workspaceId, range) => ({
      year: range.year,
      month: range.month,
      rows: [],
    }),
    voidConfirmedSale: async () => {
      throw new Error("catalog writes are unavailable");
    },
    voidChatCollection: async () => {
      throw new Error("catalog writes are unavailable");
    },
    recordCollection: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listCollections: async () => [],
    listExpensePayments: async () => [],
    listCommissionPayments: async () => [],
    listCashbook: async () => [],
    listReceivedChecks: async () => [],
    depositReceivedCheck: async () => {
      throw new Error("catalog writes are unavailable");
    },
    clearReceivedCheck: async () => {
      throw new Error("catalog writes are unavailable");
    },
    bounceReceivedCheck: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listPendingSaleProposals: async () => [],
    submitSaleProposal: async () => {
      throw new Error("catalog writes are unavailable");
    },
    correctSaleProposal: async () => {
      throw new Error("catalog writes are unavailable");
    },
    confirmSaleProposal: async () => {
      throw new Error("catalog writes are unavailable");
    },
    rejectSaleProposal: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listConfirmedExpenses: async () => [],
    confirmExpense: async () => {
      throw new Error("catalog writes are unavailable");
    },
    recordPayment: async () => {
      throw new Error("catalog writes are unavailable");
    },
    voidChatExpense: async () => {
      throw new Error("catalog writes are unavailable");
    },
    markExpenseFixed: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listOpeningBalances: async () => [],
    listPartnerWithdrawals: async () => [],
    listPartnerReimbursements: async () => [],
    readPartnerDebts: async () => ({ partners: [], totalOutstandingMinor: "0" }),
    listAccountTransfers: async () => [],
    recordOpeningBalance: async () => {
      throw new Error("catalog writes are unavailable");
    },
    recordPartnerWithdrawal: async () => {
      throw new Error("catalog writes are unavailable");
    },
    recordPartnerReimbursement: async () => {
      throw new Error("catalog writes are unavailable");
    },
    recordAccountTransfer: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listSellerCommissionRates: async () => [],
    setSellerCommissionRate: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listSaleCommissions: async () => [],
    recordCommissionPayment: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listDocuments: async () => [],
    readDocumentFile: async () => {
      throw new Error("catalog writes are unavailable");
    },
    receiveDocument: async () => {
      throw new Error("catalog writes are unavailable");
    },
    listPendingDocumentReviews: async () => [],
    claimDocumentExtraction: async () => null,
    saveDocumentExtraction: async () => {
      throw new Error("catalog writes are unavailable");
    },
    reprocessDocument: async () => {
      throw new Error("catalog writes are unavailable");
    },
    readTelegramLinkStatus: async () => ({
      linked: false,
      externalUsername: null,
      linkedAt: null,
    }),
    issueTelegramLinkCode: async () => {
      throw new Error("catalog writes are unavailable");
    },
    revokeTelegramLink: async () => {
      throw new Error("catalog writes are unavailable");
    },
    messagingUpdateOutcome: async () => null,
    rememberMessagingUpdate: async (input) => input.outcome,
    consumeTelegramLinkCode: async () => "link_rejected",
    resolveTelegramSender: async () => null,
    linkDocumentReview: async () => {
      throw new Error("catalog writes are unavailable");
    },
    discardDocumentReview: async () => {
      throw new Error("catalog writes are unavailable");
    },
    readOperationalDashboard: async () => {
      throw new Error("catalog writes are unavailable");
    },
    readMonthEndDashboard: async () => {
      throw new Error("catalog writes are unavailable");
    },
    changeSaleBillingStatus: unavailableWrite,
    revertSaleInvoice: unavailableWrite,
    listPendingInvoiceSales: async () => [],
    unlinkDocumentFromSale: unavailableWrite,
    readDocumentTriage: async () => null,
    setDocumentDirection: unavailableWrite,
    readChatContext: async () => null,
    readActiveConversation: async () => null,
    readConversation: async () => null,
    readUserChat: async () => null,
    readConfirmedSale: unavailableWrite,
    openConversation: unavailableWrite,
    saveConversation: unavailableWrite,
    cancelActiveConversation: async () => {},
    close: async () => {},
  };
}

/** Writes and reads that need PostgreSQL fail in the test shell, never silently. */
const unavailableWrite = async (): Promise<never> => {
  throw new Error("catalog writes are unavailable");
};
