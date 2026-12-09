import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

describe("persistence harness foundation", () => {
  it("uses drizzle-orm + pg and forbids push as a script authority", () => {
    const pkg = JSON.parse(read("packages/persistence/package.json")) as {
      dependencies?: Record<string, string>;
      scripts?: Record<string, string>;
    };
    expect(pkg.dependencies?.["drizzle-orm"]).toBeTruthy();
    expect(pkg.dependencies?.pg).toBeTruthy();
    expect(pkg.dependencies?.prisma).toBeUndefined();
    expect(pkg.dependencies?.typeorm).toBeUndefined();
    expect(JSON.stringify(pkg.scripts ?? {})).not.toMatch(/drizzle-kit\s+push/);
    expect(Object.keys(pkg.scripts ?? {})).not.toContain("push");
    expect(pkg.scripts?.check).toContain("cli-migration-drift");
  });

  it("ships a drizzle-kit generated SQL+journal+snapshot chain for harness + tenancy fixtures", () => {
    const sql = read("packages/persistence/migrations/0000_harness_probe.sql");
    expect(sql).toContain("CREATE SCHEMA");
    expect(sql).toContain("harness_probe");
    expect(sql).not.toMatch(/\b(sales|expenses|treasury|invoices)\b/i);
    const tenancySql = read("packages/persistence/migrations/0001_tenancy_fixtures.sql");
    expect(tenancySql).toContain("tenancy_parent");
    expect(tenancySql).toContain("tenancy_child");
    expect(tenancySql).toContain("tenancy_child_parent_workspace_fk");
    expect(tenancySql).not.toMatch(/\b(sales|expenses|treasury|invoices)\b/i);
    const journal = read("packages/persistence/migrations/meta/_journal.json");
    expect(journal).toContain("0000_harness_probe");
    expect(journal).toContain("0001_tenancy_fixtures");
    const snapshot = JSON.parse(
      read("packages/persistence/migrations/meta/0001_snapshot.json"),
    ) as { tables: Record<string, unknown> };
    expect(Object.keys(snapshot.tables).sort()).toEqual([
      "persistence.harness_probe",
      "persistence.tenancy_child",
      "persistence.tenancy_parent",
    ]);
  });

  it("runs tenant-safe, money, and concurrency integration tests inside the persistence harness", () => {
    expect(read("scripts/persistence-harness.mjs")).toContain("PERSISTENCE_INTEGRATION");
    expect(read("scripts/persistence-harness.mjs")).toContain("tenancy.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("money.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("concurrency.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("rls-isolation.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain(
      "command-runtime.integration.test.ts",
    );
    expect(read("scripts/persistence-harness.mjs")).toContain("master-data.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("confirmed-sale.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("sale-proposal.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("collection.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("received-check.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain(
      "expense-payment.integration.test.ts",
    );
    expect(read("scripts/persistence-harness.mjs")).toContain(
      "treasury-position.integration.test.ts",
    );
    expect(read("scripts/persistence-harness.mjs")).toContain("dashboard.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("commission.integration.test.ts");
    expect(read("scripts/persistence-harness.mjs")).toContain("catalog.integration.test.ts");
  });

  it("keeps the PostgreSQL harness script out of the cheap PR workflow", () => {
    const root = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
    expect(root.scripts?.["persistence:harness"]).toContain("persistence-harness.mjs");
    expect(read(".github/workflows/ci.yml")).not.toContain("persistence:harness");
    expect(read("quality/pr-gates.yml")).toMatch(
      /when_persistence_harness_exists:[\s\S]*status:\s*active/,
    );
  });

  it("renders harness compose with only host 54329 and no developer container_name", () => {
    const rendered = spawnSync(
      "docker",
      ["compose", "-f", "compose.persistence-harness.yaml", "config"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(rendered.status, rendered.stderr).toBe(0);
    const config = rendered.stdout;
    expect(config).toMatch(/published:\s*"54329"/);
    expect(config).not.toMatch(/published:\s*"5432"/);
    expect(config).toContain("target: 5432");
    expect(config).not.toContain("controlpyme-postgres");
    expect(config).not.toMatch(/container_name:\s*controlpyme-postgres/);
    expect(read("scripts/persistence-harness.mjs")).toContain("compose.persistence-harness.yaml");
    expect(read("scripts/persistence-harness.mjs")).not.toContain("compose.yaml");
  });
});
