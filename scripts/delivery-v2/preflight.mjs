#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const required = [
  ["git", ["--version"]],
  ["gh", ["--version"]],
  ["node", ["--version"]],
  ["pnpm", ["--version"]],
  ["docker", ["--version"]],
  ["docker", ["compose", "version"]],
  ["cursor-agent", ["--version"]],
];

let failed = false;
for (const [command, args] of required) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error || result.status !== 0) {
    failed = true;
    console.error(`MISSING ${command} ${args.join(" ")}`);
  } else {
    const version = (result.stdout || result.stderr || "").trim().split("\n")[0];
    console.log(`OK ${command}: ${version}`);
  }
}

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor !== 24) {
  failed = true;
  console.error(`INVALID node: expected major 24, received ${process.versions.node}`);
}

const pnpmVersion = spawnSync("pnpm", ["--version"], { encoding: "utf8" });
if (pnpmVersion.status === 0 && Number((pnpmVersion.stdout || "").trim().split(".")[0]) !== 11) {
  failed = true;
  console.error(`INVALID pnpm: expected major 11, received ${pnpmVersion.stdout.trim()}`);
}

const ghAuth = spawnSync("gh", ["auth", "status"], { encoding: "utf8" });
if (ghAuth.status !== 0) {
  failed = true;
  console.error("INVALID gh: authentication is not ready");
}

const dockerInfo = spawnSync("docker", ["info"], { encoding: "utf8" });
if (dockerInfo.status !== 0) {
  failed = true;
  console.error("INVALID docker: daemon is not reachable");
}

if (failed) process.exit(1);
console.log("delivery_local_preflight_ok");
