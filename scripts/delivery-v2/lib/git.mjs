import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXPECTED_PACKAGE, EXPECTED_REPO } from "./constants.mjs";
import { argsForPlan, assertGitArgsAllowed } from "./branch.mjs";

export function parseGithubRemote(url) {
  const match = String(url || "").match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?$/);
  if (!match) return null;
  return `${match[1]}/${match[2]}`;
}

export function pathsFromStatusEntries(entries) {
  const paths = [];
  for (const entry of entries || []) {
    const raw = String(entry).slice(3).trim();
    const target = raw.includes(" -> ") ? raw.split(" -> ").at(-1) : raw;
    const cleaned = String(target || "")
      .trim()
      .replace(/^"|"$/g, "");
    if (cleaned) paths.push(cleaned);
  }
  return paths;
}

export function parseStatusPorcelain(stdout) {
  const lines = String(stdout || "")
    .split("\n")
    .filter((line) => line.length > 0);
  const header = lines.find((line) => line.startsWith("## ")) || "";
  const entries = lines.filter((line) => !line.startsWith("## "));
  const detached = header.includes("no branch");
  let branch = null;
  if (!detached && header.startsWith("## ")) {
    branch = header.slice(3).split("...")[0].trim() || null;
  }
  return { branch, detached, dirty: entries.length > 0, entries, header };
}

function run(cwd, args) {
  assertGitArgsAllowed(args);
  return spawnSync("git", args, { cwd, encoding: "utf8" });
}

export function createGit(cwd) {
  return {
    inspect() {
      const remote = run(cwd, ["remote", "get-url", "origin"]);
      if (remote.status !== 0) {
        return { ok: false, message: "git remote origin is unavailable" };
      }
      const repo = parseGithubRemote((remote.stdout || "").trim());
      if (repo !== EXPECTED_REPO) {
        return {
          ok: false,
          message: `repository is ${repo || "unknown"}, expected ${EXPECTED_REPO}`,
        };
      }
      let packageName = "";
      try {
        packageName = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")).name;
      } catch {
        return { ok: false, message: "package.json could not be read" };
      }
      if (packageName !== EXPECTED_PACKAGE) {
        return {
          ok: false,
          message: `package name is ${packageName}, expected ${EXPECTED_PACKAGE}`,
        };
      }
      const status = run(cwd, ["status", "--porcelain=v1", "-b"]);
      if (status.status !== 0) return { ok: false, message: "git status failed" };
      const parsed = parseStatusPorcelain(status.stdout);
      const merge = run(cwd, ["rev-parse", "-q", "--verify", "MERGE_HEAD"]);
      const rebase = run(cwd, ["rev-parse", "-q", "--verify", "REBASE_HEAD"]);
      return {
        ok: true,
        repo,
        packageName,
        ...parsed,
        mergeInProgress: merge.status === 0,
        rebaseInProgress: rebase.status === 0,
      };
    },
    fetch() {
      const result = run(cwd, ["fetch", "origin"]);
      if (result.status !== 0) {
        return { ok: false, message: "git fetch origin failed" };
      }
      return { ok: true };
    },
    hasOriginDevelop() {
      const result = run(cwd, ["rev-parse", "--verify", "origin/develop"]);
      return result.status === 0;
    },
    listBranches() {
      const local = run(cwd, ["branch", "--list", "--format=%(refname:short)"]);
      if (local.status !== 0) return { ok: false, message: "git branch --list failed" };
      const remote = run(cwd, ["ls-remote", "--heads", "origin"]);
      if (remote.status !== 0) return { ok: false, message: "git ls-remote failed" };
      const localBranches = String(local.stdout || "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const remoteBranches = [];
      for (const line of String(remote.stdout || "").split("\n")) {
        const ref = line.split("\t")[1] || "";
        if (ref.startsWith("refs/heads/")) remoteBranches.push(ref.slice("refs/heads/".length));
      }
      return { ok: true, local: localBranches, remote: remoteBranches };
    },
    applyBranchPlan(plan) {
      if (plan.action === "switch") {
        const status = run(cwd, ["status", "--porcelain=v1", "-b"]);
        const current = parseStatusPorcelain(status.stdout || "").branch;
        if (current === plan.branch) return { ok: true, branch: plan.branch };
      }
      const args = argsForPlan(plan);
      const result = run(cwd, args);
      if (result.status !== 0) {
        return { ok: false, message: `git ${args.join(" ")} failed` };
      }
      return { ok: true, branch: plan.branch };
    },
    changedPaths() {
      const result = run(cwd, ["diff", "--name-only", "origin/develop"]);
      if (result.status !== 0) return { ok: false, message: "git diff --name-only failed" };
      const status = run(cwd, ["status", "--porcelain=v1", "-b"]);
      if (status.status !== 0) return { ok: false, message: "git status failed" };
      const parsed = parseStatusPorcelain(status.stdout);
      const diffPaths = String(result.stdout || "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      return {
        ok: true,
        paths: [...new Set([...diffPaths, ...pathsFromStatusEntries(parsed.entries)])],
      };
    },
    hasChangesVsBase() {
      const paths = this.changedPaths();
      if (!paths.ok) return paths;
      const status = run(cwd, ["status", "--porcelain=v1", "-b"]);
      if (status.status !== 0) return { ok: false, message: "git status failed" };
      const parsed = parseStatusPorcelain(status.stdout);
      return { ok: true, changed: paths.paths.length > 0 || parsed.dirty };
    },
  };
}

export function assessWorkingTree(snapshot, checkpoint) {
  if (!snapshot.ok) return { ok: false, message: snapshot.message };
  if (snapshot.detached) return { ok: false, message: "detached HEAD; refusing to continue" };
  if (snapshot.mergeInProgress)
    return { ok: false, message: "merge in progress; refusing to continue" };
  if (snapshot.rebaseInProgress) {
    return { ok: false, message: "rebase in progress; refusing to continue" };
  }
  if (!snapshot.dirty) return { ok: true };
  const owned =
    checkpoint &&
    checkpoint.branch === snapshot.branch &&
    checkpoint.state !== "IDLE" &&
    Number.isInteger(checkpoint.issueNumber);
  if (owned) return { ok: true, owned: true };
  return {
    ok: false,
    message: "working tree has changes the delivery worker does not recognize as its own",
  };
}
