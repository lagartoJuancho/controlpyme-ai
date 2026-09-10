import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { configPackage } from "@controlpyme/config";
import { contractsPackage } from "@controlpyme/contracts";
import { observabilityPackage } from "@controlpyme/observability";
import { persistencePackage } from "@controlpyme/persistence";
import { sharedKernelPackage } from "@controlpyme/shared-kernel";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function readJson(relativePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(repoRoot, relativePath), "utf8")) as Record<string, unknown>;
}

describe("canonical package public entrypoints", () => {
  it.each([
    ["packages/contracts/package.json", "@controlpyme/contracts", contractsPackage],
    ["packages/shared-kernel/package.json", "@controlpyme/shared-kernel", sharedKernelPackage],
    ["packages/config/package.json", "@controlpyme/config", configPackage],
    ["packages/observability/package.json", "@controlpyme/observability", observabilityPackage],
    ["packages/persistence/package.json", "@controlpyme/persistence", persistencePackage],
  ] as const)("%s exports only the root entrypoint", (manifest, name, imported) => {
    const pkg = readJson(manifest);
    expect(pkg.name).toBe(name);
    expect(pkg.exports).toEqual({
      ".": {
        types: "./src/index.ts",
        import: "./src/index.ts",
        default: "./src/index.ts",
      },
    });
    expect(imported.name).toBe(name);
  });

  it("does not publish a contracts internal subpath", () => {
    const pkg = readJson("packages/contracts/package.json");
    const exports = pkg.exports as Record<string, unknown>;
    expect(exports["./src/internal/not-exported"]).toBeUndefined();
    expect(exports["./internal/not-exported"]).toBeUndefined();
  });
});
