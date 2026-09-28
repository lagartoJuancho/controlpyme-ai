#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const required = [
  ["git", ["--version"]],
  ["gh", ["--version"]],
  ["node", ["--version"]],
  ["pnpm", ["--version"]],
  ["docker", ["--version"]],
  ["docker", ["compose", "version"]],
  ["agent", ["--version"]],
];

export function runPreflight(spawn = spawnSync, versions = process.versions) {
  const lines = [];
  let failed = false;

  for (const [command, args] of required) {
    const result = spawn(command, args, { encoding: "utf8" });
    if (result.error || result.status !== 0) {
      failed = true;
      lines.push(`MISSING ${command} ${args.join(" ")}`);
      if (command === "agent") {
        lines.push(
          "INVALID agent: install and configure the Cursor Agent CLI (`agent`), then authenticate with `agent login` or CURSOR_API_KEY",
        );
      }
    } else {
      const version = (result.stdout || result.stderr || "").trim().split("\n")[0];
      lines.push(`OK ${command}: ${version}`);
    }
  }

  const nodeMajor = Number(String(versions.node).split(".")[0]);
  if (nodeMajor !== 24) {
    failed = true;
    lines.push(`INVALID node: expected major 24, received ${versions.node}`);
  }

  const pnpmVersion = spawn("pnpm", ["--version"], { encoding: "utf8" });
  if (
    pnpmVersion.status === 0 &&
    Number(
      String(pnpmVersion.stdout || "")
        .trim()
        .split(".")[0],
    ) !== 11
  ) {
    failed = true;
    lines.push(
      `INVALID pnpm: expected major 11, received ${String(pnpmVersion.stdout || "").trim()}`,
    );
  }

  const ghAuth = spawn("gh", ["auth", "status"], { encoding: "utf8" });
  if (ghAuth.status !== 0) {
    failed = true;
    lines.push("INVALID gh: authentication is not ready");
  }

  const dockerInfo = spawn("docker", ["info"], { encoding: "utf8" });
  if (dockerInfo.status !== 0) {
    failed = true;
    lines.push("INVALID docker: daemon is not reachable");
  }

  if (!failed) lines.push("delivery_local_preflight_ok");
  return { ok: !failed, lines };
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isDirectRun()) {
  const result = runPreflight();
  for (const line of result.lines) {
    if (line.startsWith("MISSING") || line.startsWith("INVALID")) console.error(line);
    else console.log(line);
  }
  if (!result.ok) process.exit(1);
}
