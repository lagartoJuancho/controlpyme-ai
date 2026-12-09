import type { CatalogRead } from "@controlpyme/persistence";

/** Empty catalog for the test shell, which boots without PostgreSQL. */
export function createEmptyCatalog(): CatalogRead {
  return {
    listCustomers: async () => [],
    listSellers: async () => [],
    listSuppliers: async () => [],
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
    recordCollection: async () => {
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
    close: async () => {},
  };
}
