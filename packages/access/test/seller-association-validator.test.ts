/**
 * Seller association validator tests.
 * Security review finding 3: ACTIVE SELLER fail-closed.
 */

import { describe, it, expect } from "vitest";
import { FailClosedSellerValidator } from "../src/seller-association-validator.js";

describe("FailClosedSellerValidator", () => {
  it("should fail closed for SELLER (no Seller table exists yet)", async () => {
    const validator = new FailClosedSellerValidator();

    const result = await validator.validateSellerAssociation("user-uuid-1", "workspace-uuid-1");

    expect(result).toBe(false);
  });

  it("should fail closed for any user/workspace combination", async () => {
    const validator = new FailClosedSellerValidator();

    const result1 = await validator.validateSellerAssociation(
      "different-user",
      "different-workspace",
    );
    const result2 = await validator.validateSellerAssociation("another-user", "another-workspace");

    expect(result1).toBe(false);
    expect(result2).toBe(false);
  });
});
