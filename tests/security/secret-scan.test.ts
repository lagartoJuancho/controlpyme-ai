import { mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const secretScan = join(repoRoot, "scripts/secret-scan.mjs");

function syntheticSecret(): string {
  return ["cpme", "synthetic", "secret", "fixture", "gate"].join("_");
}

describe("secret scan", () => {
  it("passes on the tracked repository without a committed secret", () => {
    const result = spawnSync(process.execPath, [secretScan], {
      cwd: repoRoot,
      encoding: "utf8",
      env: process.env,
    });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });

  it("detects a synthetic fixture secret that is never committed", () => {
    const directory = mkdtempSync(join(tmpdir(), "cpme-secret-"));
    const fixture = join(directory, "leaked.txt");
    writeFileSync(fixture, `token=${syntheticSecret()}\n`, "utf8");
    const result = spawnSync(process.execPath, [secretScan, fixture], {
      cwd: repoRoot,
      encoding: "utf8",
      env: process.env,
    });
    expect(result.status, `${result.stdout}\n${result.stderr}`).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/secretlint-rule-pattern|found matching/);
  });
});
