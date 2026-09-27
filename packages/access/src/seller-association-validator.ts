/**
 * Seller association validator port (fail-closed).
 * Issue #65 security review finding 3.
 *
 * ACTIVE SELLER authentication requires exactly one valid same-workspace Seller association.
 * Seller persistence belongs EP-14-008; this port fails closed until that association can be proven.
 */

/**
 * Seller association validator interface.
 * Implementers prove canonical Seller association or fail closed.
 */
export interface ISellerAssociationValidator {
  /**
   * Validate that an ACTIVE SELLER has exactly one valid same-workspace Seller association.
   * Returns true if association is proven; false to fail closed.
   *
   * @param userId - Internal ControlPyme user ID
   * @param workspaceId - Internal ControlPyme workspace ID
   * @returns true if SELLER association proven, false to fail closed
   */
  validateSellerAssociation(userId: string, workspaceId: string): Promise<boolean>;
}

/**
 * Fail-closed Seller association validator (no Seller table exists yet).
 * Always returns false for SELLER role until EP-14-008 implements persistence.
 */
export class FailClosedSellerValidator implements ISellerAssociationValidator {
  async validateSellerAssociation(_userId: string, _workspaceId: string): Promise<boolean> {
    // Fail closed: Seller table does not exist yet (EP-14-008)
    // Cannot prove valid Seller association, so ACTIVE SELLER cannot authenticate
    return false;
  }
}
