import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function readJson(relativePath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(repoRoot, relativePath), "utf8")) as Record<string, unknown>;
}

describe("canonical monorepo layout", () => {
  it.each([
    "apps/web",
    "apps/api",
    "apps/worker",
    "apps/scheduler",
    "packages/contracts",
    "packages/shared-kernel",
    "packages/config",
    "packages/observability",
    "backend",
    "tests",
    "evals",
    "performance",
    "infra",
  ])("includes %s", (relativePath) => {
    expect(existsSync(join(repoRoot, relativePath))).toBe(true);
  });

  it("does not add speculative product modules under backend", () => {
    const listing = readFileSync(join(repoRoot, "backend/README.md"), "utf8");
    expect(listing).toContain("layout placeholder");
    expect(existsSync(join(repoRoot, "backend/sales"))).toBe(false);
    expect(existsSync(join(repoRoot, "backend/treasury"))).toBe(false);
  });
});

describe("pnpm authority", () => {
  it("declares pnpm as the only JS/TS package manager", () => {
    const pkg = readJson("package.json");
    expect(pkg.packageManager).toMatch(/^pnpm@11\./);
    expect(pkg.workspaces).toBeUndefined();
    expect(readFileSync(join(repoRoot, "pnpm-workspace.yaml"), "utf8")).toContain(
      "engineStrict: true",
    );
    expect(existsSync(join(repoRoot, "pnpm-lock.yaml"))).toBe(true);
    expect(existsSync(join(repoRoot, "package-lock.json"))).toBe(false);
    expect(existsSync(join(repoRoot, "yarn.lock"))).toBe(false);
  });
});

describe("Node.js 24 LTS", () => {
  it("pins Node 24 in engines and runtime", () => {
    const pkg = readJson("package.json");
    const engines = pkg.engines as Record<string, string>;
    expect(engines.node).toContain("24");
    expect(readFileSync(join(repoRoot, ".nvmrc"), "utf8").trim()).toBe("24");
    expect(readFileSync(join(repoRoot, ".node-version"), "utf8").trim()).toBe("24");
    expect(Number(process.versions.node.split(".")[0])).toBe(24);
  });
});

describe("TypeScript strict base", () => {
  it("exports a reusable strict tsconfig", () => {
    const tsconfig = readJson("tsconfig.base.json");
    const compilerOptions = tsconfig.compilerOptions as Record<string, unknown>;
    expect(compilerOptions.strict).toBe(true);
    expect(compilerOptions.noUncheckedIndexedAccess).toBe(true);
  });

  it("is consumed by canonical TypeScript shells", () => {
    for (const relativePath of [
      "apps/api/tsconfig.json",
      "apps/scheduler/tsconfig.json",
      "packages/contracts/tsconfig.json",
      "packages/shared-kernel/tsconfig.json",
      "packages/config/tsconfig.json",
      "packages/observability/tsconfig.json",
    ]) {
      const tsconfig = readJson(relativePath);
      expect(tsconfig.extends).toBe("../../tsconfig.base.json");
    }
  });
});

describe("Turborepo tasks", () => {
  it("declares composable format/lint/typecheck/test/build tasks", () => {
    const turbo = readJson("turbo.json");
    const tasks = turbo.tasks as Record<string, unknown>;
    expect(Object.keys(tasks).sort()).toEqual(["build", "format", "lint", "test", "typecheck"]);
  });
});

describe("API TypeScript shell", () => {
  it("replaces FastAPI with a NestJS workspace and leaves the worker Python runtime", () => {
    expect(existsSync(join(repoRoot, "apps/api/package.json"))).toBe(true);
    expect(existsSync(join(repoRoot, "apps/api/pyproject.toml"))).toBe(false);
    expect(existsSync(join(repoRoot, "apps/worker/pyproject.toml"))).toBe(true);
    const pkg = readJson("apps/api/package.json");
    const dependencies = pkg.dependencies as Record<string, string>;
    expect(pkg.name).toBe("@controlpyme/api");
    expect(dependencies["@nestjs/core"]).toBe("catalog:");
    expect(dependencies["@nestjs/platform-fastify"]).toBe("catalog:");
    expect(dependencies["@nestjs/platform-express"]).toBeUndefined();
    expect(readFileSync(join(repoRoot, "pnpm-workspace.yaml"), "utf8")).toContain('"apps/api"');
  });
});
