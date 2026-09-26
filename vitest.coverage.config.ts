import { readFileSync } from "node:fs";
import { globSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const repoRoot = dirname(fileURLToPath(import.meta.url));

function readCoveragePolicy(): {
  global: { lines: number; branches: number };
  financialDomain: { include: string[]; lines: number; branches: number };
  include: string[];
  exclude: string[];
} {
  return JSON.parse(readFileSync(join(repoRoot, "quality/coverage-policy.json"), "utf8")) as {
    global: { lines: number; branches: number };
    financialDomain: { include: string[]; lines: number; branches: number };
    include: string[];
    exclude: string[];
  };
}

const policy = readCoveragePolicy();

function financialDomainThresholds(): Record<string, { lines: number; branches: number }> {
  const files = policy.financialDomain.include.flatMap((pattern) =>
    globSync(pattern, { cwd: repoRoot }),
  );
  if (files.length === 0) {
    return {};
  }
  return Object.fromEntries(
    policy.financialDomain.include.map((pattern) => [
      pattern,
      {
        lines: policy.financialDomain.lines,
        branches: policy.financialDomain.branches,
      },
    ]),
  );
}

export default defineConfig({
  test: {
    projects: [
      "vitest.config.ts",
      "apps/api/vitest.config.ts",
      "apps/worker/vitest.config.ts",
      "apps/scheduler/vitest.config.ts",
<<<<<<< HEAD
      "apps/web/vitest.config.ts",
=======
      "apps/web/vite.config.ts",
      "packages/access",
>>>>>>> 3f7650e (fix: include @controlpyme/access in coverage config)
      "packages/persistence",
      "packages/shared-kernel",
    ],
    coverage: {
      provider: "v8",
      reportsDirectory: "./coverage",
      reporter: ["text", "json-summary"],
      include: policy.include,
      exclude: policy.exclude,
      thresholds: {
        lines: policy.global.lines,
        branches: policy.global.branches,
        ...financialDomainThresholds(),
      },
    },
  },
});
