import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  cruisePaths,
  expandTypeScriptFiles,
  productionTypeScriptRoots,
  violationNames,
} from "./cruise.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const fixtures = join(repoRoot, "tests/architecture/fixtures");
const productionGraph = [...productionTypeScriptRoots];

describe("canonical dependency graph", () => {
  it("allows production packages and the API, worker, and scheduler shells", () => {
    const result = cruisePaths(productionGraph);
    expect(expandTypeScriptFiles(productionGraph).length).toBeGreaterThan(0);
    expect(result.violations, result.output).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("allows a fixture module that respects layers and public contracts", () => {
    const result = cruisePaths([join(fixtures, "valid-module")]);
    expect(expandTypeScriptFiles([join(fixtures, "valid-module")]).length).toBeGreaterThan(0);
    expect(result.violations, result.output).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

describe("negative architecture fixtures", () => {
  it("rejects cross-module internal imports", () => {
    const result = cruisePaths([join(fixtures, "invalid-cross-module")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-cross-module-internals");
  });

  it("rejects Domain importing Infrastructure", () => {
    const result = cruisePaths([join(fixtures, "invalid-domain-infrastructure")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-domain-to-infrastructure");
  });

  it("rejects Domain importing application frameworks", () => {
    const result = cruisePaths([join(fixtures, "invalid-domain-framework")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-domain-to-framework");
  });

  it("rejects Domain importing external providers", () => {
    const result = cruisePaths([join(fixtures, "invalid-domain-provider")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-domain-to-external-provider");
  });

  it("rejects deep imports into package internals", () => {
    const result = cruisePaths([join(fixtures, "invalid-deep-import")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-package-deep-imports");
  });

  it("rejects Domain importing observability", () => {
    const result = cruisePaths([join(fixtures, "invalid-domain-observability")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-domain-to-observability");
  });

  it("rejects Domain importing runtime config", () => {
    const result = cruisePaths([join(fixtures, "invalid-domain-config")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-domain-to-config");
  });

  it("rejects new canonical use of the legacy shared package", () => {
    const result = cruisePaths([join(fixtures, "invalid-legacy-shared")]);
    expect(result.ok).toBe(false);
    expect(violationNames(result)).toContain("no-canonical-legacy-shared");
  });
});

describe("shared-kernel minimality", () => {
  it("does not host legacy document, review, extraction or financial rule files", () => {
    const kernelSrc = join(repoRoot, "packages/shared-kernel/src");
    const files = readdirSync(kernelSrc, { recursive: true }).map(String);
    expect(files).toEqual(["index.ts"]);
    expect(existsSync(join(repoRoot, "packages/shared-kernel/src/money.ts"))).toBe(false);
    expect(existsSync(join(repoRoot, "packages/shared-kernel/src/workspace-context.ts"))).toBe(
      false,
    );
    expect(existsSync(join(repoRoot, "packages/shared/src/review-policy.ts"))).toBe(true);
  });
});
