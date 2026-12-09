#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const args = new Set(process.argv.slice(2));
const withPersistence = args.has("--with-persistence");

for (const arg of args) {
  if (arg !== "--with-persistence") {
    console.error(`Unknown argument: ${arg}`);
    process.exit(2);
  }
}

function run(command, commandArgs) {
  console.log(`\n> ${command} ${commandArgs.join(" ")}`);
  const result = spawnSync(command, commandArgs, { stdio: "inherit", env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("pnpm", ["check"]);

if (withPersistence) {
  run("pnpm", ["persistence:harness"]);
  run("node", ["./scripts/access-integration-harness.mjs"]);
}

console.log(`\nverify_local_ok persistence=${withPersistence ? "yes" : "no"}`);
