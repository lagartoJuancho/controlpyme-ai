/**
 * Seller scope resolution (D-ARCH-246, G3-3).
 * Issue #66.
 *
 * An ACTIVE SELLER may receive seller scope only when exactly one same-workspace
 * Seller association is proven. Seller persistence belongs to EP-14-008.
 * Until that association exists, resolution fails closed.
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
 * No Seller table exists yet. Every lookup is absent, so seller scope is denied.
 */
export class FailClosedSellerScopeResolver implements ISellerScopeResolver {
  async resolveSellerScope(_userId: string, _workspaceId: string): Promise<SellerScopeResolution> {
    return { outcome: "absent" };
  }
}
