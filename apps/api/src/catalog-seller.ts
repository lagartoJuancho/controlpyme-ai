import type { ISellerAssociationValidator } from "@controlpyme/access";
import type { ISellerScopeResolver } from "@controlpyme/access";
import type { CatalogRead } from "@controlpyme/persistence";

/**
 * Proves parties.seller for session creation and for seller scope.
 * Absent or ambiguous stays fail-closed: the seller gets no session.use.
 */
export class CatalogSellerGateway implements ISellerAssociationValidator, ISellerScopeResolver {
  constructor(private readonly catalog: CatalogRead) {}

  async validateSellerAssociation(userId: string, workspaceId: string): Promise<boolean> {
    const found = await this.catalog.resolveSeller(workspaceId, userId);
    return found.outcome === "resolved";
  }

  resolveSellerScope(userId: string, workspaceId: string) {
    return this.catalog.resolveSeller(workspaceId, userId);
  }
}
