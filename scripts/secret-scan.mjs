#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const secretlintBin = join(repoRoot, "node_modules/.bin/secretlint");
const targets = process.argv.slice(2);
const args = targets.length > 0 ? targets : ["**/*"];

const result = spawnSync(secretlintBin, args, {
  cwd: repoRoot,
  stdio: "inherit",
  env: process.env,
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
