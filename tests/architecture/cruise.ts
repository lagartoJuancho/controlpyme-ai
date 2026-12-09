import { globSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const depcruiseBin = join(repoRoot, "node_modules/.bin/depcruise");

export const productionTypeScriptRoots = [
  "packages/contracts",
  "packages/shared-kernel",
  "packages/config",
  "packages/observability",
  "packages/access",
  "apps/scheduler",
  "apps/api",
  "apps/worker",
  "apps/web",
] as const;

export type CruiseViolation = {
  from: string;
  to: string;
  rule: { name: string; severity: string };
};

export type CruiseResult = {
  ok: boolean;
  status: number;
  violations: CruiseViolation[];
  output: string;
};

export function expandTypeScriptFiles(paths: readonly string[]): string[] {
  const files = paths.flatMap((input) => {
    const path = (isAbsolute(input) ? relative(repoRoot, input) : input).replaceAll("\\", "/");
    if (/\.(c|m)?[jt]sx?$/.test(path)) {
      return [path];
    }
    return globSync(`${path}/**/*.{ts,tsx,js,mjs,cjs}`, { cwd: repoRoot });
  });
  return [...new Set(files)].filter((file) => !/\.test\.(c|m)?[jt]sx?$/.test(file)).sort();
}

function parseViolations(stdout: string): CruiseViolation[] {
  const start = stdout.indexOf("{");
  const end = stdout.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return [];
  }
  const parsed = JSON.parse(stdout.slice(start, end + 1)) as {
    summary?: { violations?: CruiseViolation[] };
  };
  return parsed.summary?.violations ?? [];
}

export function cruisePaths(paths: readonly string[]): CruiseResult {
  const files = expandTypeScriptFiles(paths);
  if (files.length === 0) {
    return {
      ok: true,
      status: 0,
      violations: [],
      output: `architecture: no TypeScript files under ${paths.join(", ")}`,
    };
  }

  const result = spawnSync(
    depcruiseBin,
    [
      "--config",
      "dependency-cruiser.cjs",
      "--output-type",
      "json",
      "--no-progress",
      "--",
      ...files,
    ],
    { cwd: repoRoot, encoding: "utf8" },
  );

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  let violations: CruiseViolation[] = [];
  let parsed = false;
  try {
    violations = parseViolations(result.stdout ?? "");
    parsed = (result.stdout ?? "").includes('"summary"');
  } catch {
    parsed = false;
  }

  return {
    ok: parsed && violations.length === 0,
    status: result.status ?? 1,
    violations,
    output,
  };
}

export function violationNames(result: CruiseResult): string[] {
  return [...new Set(result.violations.map((violation) => violation.rule.name))];
}
