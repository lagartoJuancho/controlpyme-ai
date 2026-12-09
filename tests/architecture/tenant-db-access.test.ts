import { describe, expect, it } from "vitest";
import { cruisePaths, expandTypeScriptFiles, productionTypeScriptRoots } from "./cruise.ts";

const productionGraph = [...productionTypeScriptRoots];

describe("INV-SEC-032: mandatory TenantDbContext boundary", () => {
  it("prevents direct ordinary tenant-scoped pool/client access outside approved persistence internals", () => {
    const result = cruisePaths(productionGraph);
    expect(expandTypeScriptFiles(productionGraph).length).toBeGreaterThan(0);

    const directDbViolations = result.violations.filter(
      (v) => v.rule.name === "no-direct-tenant-db-access",
    );

    if (directDbViolations.length > 0) {
      const summary = directDbViolations.map((v) => `  ${v.from} → ${v.to}`).join("\n");
      throw new Error(
        `INV-SEC-032 violated: found direct pg/drizzle imports outside approved persistence/migration/test contexts:\n${summary}\n\nAll tenant-scoped database access must use TenantDbContext (D-ARCH-411).`,
      );
    }

    expect(directDbViolations).toEqual([]);
  });
});
