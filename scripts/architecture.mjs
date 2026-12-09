import { globSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const depcruiseBin = join(repoRoot, "node_modules/.bin/depcruise");

const productionRoots = [
  "packages/contracts",
  "packages/shared-kernel",
  "packages/config",
  "packages/observability",
  "packages/access",
  "apps/scheduler",
  "apps/api",
  "apps/worker",
  "apps/web",
];

const files = [
  ...new Set(
    productionRoots.flatMap((path) =>
      globSync(`${path}/**/*.{ts,tsx,js,mjs,cjs}`, { cwd: repoRoot }),
    ),
  ),
]
  .filter((file) => !/\.test\.(c|m)?[jt]sx?$/.test(file))
  .sort();

if (files.length === 0) {
  console.error("architecture: no production TypeScript files to cruise");
  process.exit(1);
}

const result = spawnSync(
  depcruiseBin,
  ["--config", "dependency-cruiser.cjs", "--output-type", "err", "--no-progress", "--", ...files],
  { cwd: repoRoot, stdio: "inherit" },
);

process.exit(result.status ?? 1);
