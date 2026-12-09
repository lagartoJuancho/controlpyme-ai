/**
 * Seller scope resolution (D-ARCH-246, G3-3).
 * Issue #66.
 *
 * An ACTIVE SELLER may receive seller scope only when exactly one same-workspace
 * Seller association is proven. That association is `parties.seller` (EP-14-008).
 * This package does not query it. Resolution stays absent until a caller injects
 * that lookup. A missing or ambiguous association is not a broad scope.
 */

export type SellerScopeResolution =
  | { readonly outcome: "resolved"; readonly sellerId: string }
  | { readonly outcome: "absent" }
  | { readonly outcome: "ambiguous" };

/**
 * Proves the canonical Seller association. Implementations must not infer a
 * broad or empty scope when the association is missing or ambiguous.
 */
export interface ISellerScopeResolver {
  resolveSellerScope(userId: string, workspaceId: string): Promise<SellerScopeResolution>;
}

/**
 * Does not read `parties.seller`. Every lookup is absent, so seller scope is denied
 * until a persistence-backed resolver is injected.
 */
export class FailClosedSellerScopeResolver implements ISellerScopeResolver {
  async resolveSellerScope(_userId: string, _workspaceId: string): Promise<SellerScopeResolution> {
    return { outcome: "absent" };
  }
}
