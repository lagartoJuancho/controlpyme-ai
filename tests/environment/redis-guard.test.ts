import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findingsFromPackageManifest, scanRedisFiles } from "./redis-guard.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function workspacePackageJsonFiles(): string[] {
  const packages = readdirSync(join(repoRoot, "packages"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join("packages", entry.name, "package.json"));
  const apps = readdirSync(join(repoRoot, "apps"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join("apps", entry.name, "package.json"));
  return [
    "package.json",
    ...packages,
    ...apps.filter((path) => {
      try {
        readFileSync(join(repoRoot, path));
        return true;
      } catch {
        return false;
      }
    }),
  ];
}

describe("Redis MVP guard", () => {
  it("passes the canonical repo without Redis/BullMQ runtime dependencies", () => {
    const pyprojects = ["apps/worker/pyproject.toml"].flatMap((path) =>
      existsSync(join(repoRoot, path))
        ? [{ path, contents: readFileSync(join(repoRoot, path), "utf8") }]
        : [],
    );
    const files = [
      { path: "compose.yaml", contents: readFileSync(join(repoRoot, "compose.yaml"), "utf8") },
      ...pyprojects,
      ...workspacePackageJsonFiles().map((path) => ({
        path,
        contents: readFileSync(join(repoRoot, path), "utf8"),
      })),
    ];
    expect(scanRedisFiles(files)).toEqual([]);
  });

  it("detects a controlled Redis/BullMQ package dependency", () => {
    const fixture = JSON.parse(
      readFileSync(
        join(repoRoot, "tests/environment/fixtures/invalid-redis-manifest/package.json"),
        "utf8",
      ),
    ) as unknown;
    const findings = findingsFromPackageManifest(
      "tests/environment/fixtures/invalid-redis-manifest/package.json",
      fixture,
    );
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]?.reason).toMatch(/ioredis|Redis/);
  });
});
