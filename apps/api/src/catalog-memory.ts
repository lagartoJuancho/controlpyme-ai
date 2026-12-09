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
    close: async () => {},
  };
}
