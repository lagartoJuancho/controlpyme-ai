import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const map = readFileSync(join(repoRoot, "quality/requirements-map.yml"), "utf8");

function entryBlock(id: string): string {
  const match = map.match(new RegExp(`- id: ${id}\\n([\\s\\S]*?)(?=\\n  - id: |\\n[^\\s]|$)`));
  if (!match) {
    throw new Error(`missing requirements-map entry ${id}`);
  }
  return match[0];
}

function statusOf(id: string): string {
  const block = entryBlock(id);
  const status = block.match(/\n\s+status:\s*(\S+)/);
  if (!status) {
    throw new Error(`missing status for ${id}`);
  }
  return status[1]!;
}

describe("EP-14-003 requirements map closeout (#40)", () => {
  it("marks D-ARCH-396 COVERED only with real fresh/upgrade evidence refs", () => {
    expect(statusOf("D-ARCH-396")).toBe("COVERED");
    const block = entryBlock("D-ARCH-396");
    expect(block).toContain("migration-fresh.integration.test.ts");
    expect(block).toContain("migration-upgrade.integration.test.ts");
    expect(block).toContain("cli-destructive-migration-gate.ts");
    expect(block).not.toContain("planned/fresh-and-upgrade");
  });

  it("keeps EP-14-004 RLS/Auth gaps explicit and not COVERED", () => {
    expect(statusOf("D-ARCH-411")).toBe("PLANNED");
    expect(entryBlock("D-ARCH-411")).toMatch(/EP-14-004/);
    expect(entryBlock("D-ARCH-038")).toMatch(/EP-14-004/);
    expect(entryBlock("D-ARCH-039")).toMatch(/EP-14-004/);
  });

  it("does not claim documentary uniqueness or Done without review evidence", () => {
    expect(statusOf("D-ARCH-074")).toBe("PLANNED");
    expect(statusOf("D-PLAN-039")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(entryBlock("D-PLAN-039")).toMatch(/Independent review/i);
  });

  it("records narrow no-speculative-product-tables evidence for D-ARCH-417", () => {
    expect(statusOf("D-ARCH-417")).toBe("COVERED");
    expect(entryBlock("D-ARCH-417")).toContain("migration-fresh.integration.test.ts");
  });
});
