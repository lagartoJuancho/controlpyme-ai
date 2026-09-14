import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  detectDestructivePatterns,
  parseElevatedReviewsYaml,
  scanDestructiveMigrations,
  assertDestructiveMigrationsReviewed,
} from "./destructive-migration-policy.js";
import {
  listMigrationTags,
  readMigrationJournal,
  resolveHeadMigrationTag,
  resolveUpgradeBaselineTag,
} from "./migration-journal.js";

describe("migration journal helpers", () => {
  it("reads the reviewed journal and resolves HEAD / upgrade baseline", () => {
    const journal = readMigrationJournal();
    expect(journal.dialect).toBe("postgresql");
    expect(journal.entries.length).toBeGreaterThanOrEqual(2);

    const tags = listMigrationTags();
    expect(tags[0]).toBe("0000_harness_probe");
    expect(resolveHeadMigrationTag()).toBe(tags[tags.length - 1]);
    expect(resolveUpgradeBaselineTag()).toBe(tags[tags.length - 2]);
    expect(resolveUpgradeBaselineTag()).not.toBe(resolveHeadMigrationTag());
  });

  it("fails closed when upgrade baseline is missing or is already HEAD", () => {
    const temp = mkdtempSync(join(tmpdir(), "cpy-journal-"));
    try {
      mkdirSync(join(temp, "meta"), { recursive: true });
      writeFileSync(
        join(temp, "meta/_journal.json"),
        JSON.stringify({
          version: "7",
          dialect: "postgresql",
          entries: [{ idx: 0, version: "7", when: 1, tag: "0000_only", breakpoints: true }],
        }),
      );
      expect(() => resolveUpgradeBaselineTag(temp)).toThrow(/baseline fixture .* missing/i);

      writeFileSync(
        join(temp, "meta/_journal.json"),
        JSON.stringify({
          version: "7",
          dialect: "postgresql",
          entries: [
            {
              idx: 0,
              version: "7",
              when: 1,
              tag: "0002_money_rate_probe",
              breakpoints: true,
            },
          ],
        }),
      );
      expect(() => resolveUpgradeBaselineTag(temp)).toThrow(
        /requires at least one reviewed migration after/i,
      );
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});

describe("destructive migration policy", () => {
  it("detects elevated-review SQL shapes", () => {
    expect(detectDestructivePatterns("CREATE TABLE t(id int)")).toEqual([]);
    expect(detectDestructivePatterns("DROP TABLE persistence.foo")).toContain("drop-table");
    expect(detectDestructivePatterns("ALTER TABLE t DROP COLUMN x")).toContain("drop-column");
    expect(detectDestructivePatterns("TRUNCATE persistence.foo")).toContain("truncate");
    expect(detectDestructivePatterns('ALTER TABLE t ALTER COLUMN "x" TYPE text')).toContain(
      "alter-column-type",
    );
    expect(detectDestructivePatterns("DELETE FROM persistence.foo")).toContain("delete-from");
  });

  it("parses elevated review registry entries", () => {
    const parsed = parseElevatedReviewsYaml(`
reviews:
  - tag: 0004_drop_example
    issue: "#99"
    rationale: "approved data retirement"
`);
    expect(parsed).toEqual([
      {
        tag: "0004_drop_example",
        issue: "#99",
        rationale: "approved data retirement",
      },
    ]);
  });

  it("allows current additive migrations without registry entries", () => {
    const { blocking, findings } = scanDestructiveMigrations();
    expect(findings).toEqual([]);
    expect(blocking).toEqual([]);
    expect(() => assertDestructiveMigrationsReviewed()).not.toThrow();
  });

  it("blocks destructive SQL without an elevated review entry", () => {
    const temp = mkdtempSync(join(tmpdir(), "cpy-destr-"));
    const registry = join(temp, "reviews.yml");
    try {
      mkdirSync(join(temp, "meta"), { recursive: true });
      writeFileSync(
        join(temp, "meta/_journal.json"),
        JSON.stringify({
          version: "7",
          dialect: "postgresql",
          entries: [
            { idx: 0, version: "7", when: 1, tag: "0000_ok", breakpoints: true },
            { idx: 1, version: "7", when: 2, tag: "0001_drop", breakpoints: true },
          ],
        }),
      );
      writeFileSync(join(temp, "0000_ok.sql"), "CREATE TABLE persistence.t(id int);\n");
      writeFileSync(join(temp, "0001_drop.sql"), "DROP TABLE persistence.t;\n");
      writeFileSync(registry, "reviews: []\n");

      const { blocking } = scanDestructiveMigrations({
        migrationsDir: temp,
        registryPath: registry,
      });
      expect(blocking).toEqual([{ tag: "0001_drop", patternId: "drop-table", reviewed: false }]);
      expect(() =>
        assertDestructiveMigrationsReviewed({
          migrationsDir: temp,
          registryPath: registry,
        }),
      ).toThrow(/lack elevated review/i);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it("accepts destructive SQL when the elevated review registry lists the tag", () => {
    const temp = mkdtempSync(join(tmpdir(), "cpy-destr-ok-"));
    const registry = join(temp, "reviews.yml");
    try {
      mkdirSync(join(temp, "meta"), { recursive: true });
      writeFileSync(
        join(temp, "meta/_journal.json"),
        JSON.stringify({
          version: "7",
          dialect: "postgresql",
          entries: [{ idx: 0, version: "7", when: 1, tag: "0001_drop", breakpoints: true }],
        }),
      );
      writeFileSync(join(temp, "0001_drop.sql"), "DROP TABLE persistence.t;\n");
      writeFileSync(
        registry,
        `reviews:
  - tag: 0001_drop
    issue: "#40"
    rationale: "fixture retirement with elevated review"
`,
      );

      const { blocking, findings } = scanDestructiveMigrations({
        migrationsDir: temp,
        registryPath: registry,
      });
      expect(findings).toEqual([{ tag: "0001_drop", patternId: "drop-table", reviewed: true }]);
      expect(blocking).toEqual([]);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
