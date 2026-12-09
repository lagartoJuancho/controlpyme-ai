import { describe, expect, it } from "vitest";
import { FailClosedSellerScopeResolver } from "./seller-scope.js";

describe("FailClosedSellerScopeResolver", () => {
  it("reports the Seller association absent for every caller", async () => {
    const resolver = new FailClosedSellerScopeResolver();
    expect(await resolver.resolveSellerScope("user-1", "workspace-1")).toEqual({
      outcome: "absent",
    });
    expect(await resolver.resolveSellerScope("user-2", "workspace-2")).toEqual({
      outcome: "absent",
    });
  });
});
