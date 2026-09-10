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
    "packages/persistence",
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
      "apps/worker/tsconfig.json",
      "apps/scheduler/tsconfig.json",
      "apps/web/tsconfig.json",
      "packages/contracts/tsconfig.json",
      "packages/shared-kernel/tsconfig.json",
      "packages/config/tsconfig.json",
      "packages/observability/tsconfig.json",
      "packages/persistence/tsconfig.json",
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
  it("is a NestJS Fastify workspace without FastAPI", () => {
    expect(existsSync(join(repoRoot, "apps/api/package.json"))).toBe(true);
    expect(existsSync(join(repoRoot, "apps/api/pyproject.toml"))).toBe(false);
    const pkg = readJson("apps/api/package.json");
    const dependencies = pkg.dependencies as Record<string, string>;
    expect(pkg.name).toBe("@controlpyme/api");
    expect(dependencies["@nestjs/core"]).toBe("catalog:");
    expect(dependencies["@nestjs/platform-fastify"]).toBe("catalog:");
    expect(dependencies["@nestjs/platform-express"]).toBeUndefined();
    expect(readFileSync(join(repoRoot, "pnpm-workspace.yaml"), "utf8")).toContain('"apps/api"');
  });
});

describe("worker and scheduler TypeScript shells", () => {
  it("replaces the Python worker and uses Nest application contexts without HTTP", () => {
    expect(existsSync(join(repoRoot, "apps/worker/package.json"))).toBe(true);
    expect(existsSync(join(repoRoot, "apps/worker/pyproject.toml"))).toBe(false);
    expect(existsSync(join(repoRoot, "apps/scheduler/package.json"))).toBe(true);
    const workspace = readFileSync(join(repoRoot, "pnpm-workspace.yaml"), "utf8");
    expect(workspace).toContain('"apps/worker"');
    expect(workspace).toContain('"apps/scheduler"');

    for (const relativePath of ["apps/worker/package.json", "apps/scheduler/package.json"]) {
      const pkg = readJson(relativePath);
      const dependencies = pkg.dependencies as Record<string, string>;
      expect(dependencies["@nestjs/core"]).toBe("catalog:");
      expect(dependencies["@nestjs/common"]).toBe("catalog:");
      expect(dependencies["@nestjs/platform-fastify"]).toBeUndefined();
      expect(dependencies["@nestjs/platform-express"]).toBeUndefined();
      expect(dependencies.fastify).toBeUndefined();
      expect(dependencies.express).toBeUndefined();
    }
  });

  it("does not introduce queues, Redis, or scheduler agenda semantics", () => {
    const sources = [
      "apps/worker/src/runtime.ts",
      "apps/worker/src/worker.module.ts",
      "apps/scheduler/src/runtime.ts",
      "apps/scheduler/src/scheduler.module.ts",
    ].map((path) => readFileSync(join(repoRoot, path), "utf8"));
    for (const source of sources) {
      expect(source).not.toMatch(/setInterval|SQS|BullMQ|Celery|ioredis|advisory.?lock|due-work/i);
    }
  });
});

describe("Web React Vite SPA shell", () => {
  it("is a TypeScript Vite workspace without Next.js or Clerk", () => {
    const pkg = readJson("apps/web/package.json");
    const dependencies = pkg.dependencies as Record<string, string>;
    const devDependencies = pkg.devDependencies as Record<string, string>;
    expect(pkg.name).toBe("@controlpyme/web");
    expect(dependencies.react).toBe("catalog:");
    expect(dependencies["react-dom"]).toBe("catalog:");
    expect(devDependencies.vite).toBe("catalog:");
    expect(devDependencies["@vitejs/plugin-react"]).toBe("catalog:");
    expect(dependencies.next).toBeUndefined();
    expect(devDependencies.next).toBeUndefined();
    expect(dependencies["@clerk/nextjs"]).toBeUndefined();
    expect(dependencies["@controlpyme/shared"]).toBeUndefined();
    expect(existsSync(join(repoRoot, "apps/web/index.html"))).toBe(true);
    expect(existsSync(join(repoRoot, "apps/web/src/main.tsx"))).toBe(true);
    expect(existsSync(join(repoRoot, "apps/web/src/App.tsx"))).toBe(true);
    expect(existsSync(join(repoRoot, "apps/web/next.config.mjs"))).toBe(false);
    expect(existsSync(join(repoRoot, "apps/web/middleware.ts"))).toBe(false);
    expect(existsSync(join(repoRoot, "packages/shared"))).toBe(false);
    const tsconfig = readJson("apps/web/tsconfig.json");
    expect(tsconfig.extends).toBe("../../tsconfig.base.json");
    const compilerOptions = tsconfig.compilerOptions as Record<string, unknown>;
    expect(compilerOptions.jsx).toBe("react-jsx");
  });
});
