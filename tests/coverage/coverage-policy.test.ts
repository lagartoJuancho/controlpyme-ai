import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("coverage policy", () => {
  it("declares global 80/75 and prepared financial Domain 90/85", () => {
    const policy = JSON.parse(
      readFileSync(join(repoRoot, "quality/coverage-policy.json"), "utf8"),
    ) as {
      global: { lines: number; branches: number };
      financialDomain: { include: string[]; lines: number; branches: number; status: string };
    };
    expect(policy.global.lines).toBe(80);
    expect(policy.global.branches).toBe(75);
    expect(policy.financialDomain.lines).toBe(90);
    expect(policy.financialDomain.branches).toBe(85);
    expect(policy.financialDomain.include).toContain("backend/*/domain/**/*.{ts,tsx}");
    expect(policy.financialDomain.status).toMatch(/prepared/i);
  });
});
