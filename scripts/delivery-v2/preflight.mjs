#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

const TRUST_HELP = /--trust\s+Trust the current workspace without prompting/;

const required = [
  ["git", ["--version"]],
  ["gh", ["--version"]],
  ["node", ["--version"]],
  ["pnpm", ["--version"]],
  ["docker", ["--version"]],
  ["docker", ["compose", "version"]],
  ["agent", ["--version"]],
];

export function runPreflight(spawn = spawnSync, versions = process.versions, options = {}) {
  const lines = [];
  let failed = false;
  const cwd = options.cwd || process.cwd();
  const env = options.env || process.env;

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

  const agentMissing = lines.some((line) => line.startsWith("MISSING agent"));
  if (!agentMissing) {
    const status = spawn("agent", ["status", "--format", "text"], { encoding: "utf8" });
    const statusText = `${status.stdout || ""}\n${status.stderr || ""}`;
    const loggedIn = status.status === 0 && !/not logged in/i.test(statusText);
    const keyConfigured =
      typeof env.CURSOR_API_KEY === "string" && env.CURSOR_API_KEY.trim() !== "";
    if (!loggedIn && !keyConfigured) {
      failed = true;
      lines.push("INVALID agent auth: not logged in. Run `agent login` or set CURSOR_API_KEY");
    } else {
      lines.push("OK agent auth");
    }

    const help = spawn("agent", ["--help"], { encoding: "utf8" });
    const helpText = `${help.stdout || ""}\n${help.stderr || ""}`;
    if (help.status !== 0 || !TRUST_HELP.test(helpText)) {
      failed = true;
      lines.push(
        "INVALID agent trust: installed CLI does not advertise `--trust` as trusting the current workspace without prompting. Update the Cursor Agent CLI. Do not use --yolo or --force",
      );
    } else {
      lines.push("OK agent trust: --trust trusts the current workspace without prompting");
    }
  }

  const workspace = assessWorkspace(cwd, spawn);
  if (!workspace.ok) {
    failed = true;
    lines.push(workspace.message);
  } else {
    lines.push(`OK workspace: ${workspace.workspace}`);
  }

  if (!failed) lines.push("delivery_local_preflight_ok");
  return { ok: !failed, lines };
}

function assessWorkspace(cwd, spawn) {
  let directory = cwd;
  try {
    const stat = statSync(cwd);
    if (!stat.isDirectory()) {
      return { ok: false, message: "INVALID workspace: delivery cwd is not a directory" };
    }
    directory = realpathSync(cwd);
  } catch {
    return { ok: false, message: "INVALID workspace: delivery cwd is not a directory" };
  }
  if (!directory.startsWith("/")) {
    return { ok: false, message: "INVALID workspace: delivery cwd must be an absolute path" };
  }
  const top = spawn("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", cwd: directory });
  if (top.status !== 0) {
    return { ok: false, message: "INVALID workspace: git repository root is unavailable" };
  }
  const reported = String(top.stdout || "").trim();
  let root = reported;
  try {
    root = realpathSync(reported);
  } catch {
    return {
      ok: false,
      message: "INVALID workspace: cwd is not the repository root the worker can trust",
    };
  }
  if (root !== directory) {
    return {
      ok: false,
      message: "INVALID workspace: cwd is not the repository root the worker can trust",
    };
  }
  return { ok: true, workspace: directory };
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
