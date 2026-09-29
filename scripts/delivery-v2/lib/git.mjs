import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXPECTED_PACKAGE, EXPECTED_REPO } from "./constants.mjs";
import { argsForPlan, assertGitArgsAllowed, classifyBranchRelation } from "./branch.mjs";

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

function resolveBranchRef(cwd, branch) {
  if (typeof branch !== "string" || branch === "develop" || branch.startsWith("-")) return null;
  const local = run(cwd, ["rev-parse", "--verify", branch]);
  if (local.status === 0) return branch;
  const remote = run(cwd, ["rev-parse", "--verify", `origin/${branch}`]);
  if (remote.status === 0) return `origin/${branch}`;
  return null;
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
    branchRelation(branch) {
      const ref = resolveBranchRef(cwd, branch);
      if (!ref) {
        return {
          ok: false,
          relation: "unknown",
          message: `branch ${branch} relationship to origin/develop is unknown`,
        };
      }
      const branchTip = run(cwd, ["rev-parse", "--verify", ref]);
      const developTip = run(cwd, ["rev-parse", "--verify", "origin/develop"]);
      if (branchTip.status !== 0 || developTip.status !== 0) {
        return {
          ok: false,
          relation: "unknown",
          message: `branch ${branch} relationship to origin/develop is unknown`,
        };
      }
      const equal =
        String(branchTip.stdout || "").trim() === String(developTip.stdout || "").trim();
      const branchContainsDevelop = run(cwd, [
        "merge-base",
        "--is-ancestor",
        "origin/develop",
        ref,
      ]);
      const developContainsBranch = run(cwd, [
        "merge-base",
        "--is-ancestor",
        ref,
        "origin/develop",
      ]);
      if (
        !equal &&
        branchContainsDevelop.status !== 0 &&
        branchContainsDevelop.status !== 1 &&
        developContainsBranch.status !== 0 &&
        developContainsBranch.status !== 1
      ) {
        return {
          ok: false,
          relation: "unknown",
          message: `branch ${branch} relationship to origin/develop is unknown`,
        };
      }
      return {
        ok: true,
        relation: classifyBranchRelation({
          equal,
          branchContainsDevelop: branchContainsDevelop.status === 0,
          developContainsBranch: developContainsBranch.status === 0,
        }),
      };
    },
    applyBranchPlan(plan) {
      if (plan.action === "fast-forward") {
        const switched = this.applyBranchPlan(plan.checkout);
        if (!switched.ok) return switched;
        const merged = run(cwd, ["merge", "--ff-only", "origin/develop"]);
        if (merged.status !== 0) {
          return {
            ok: false,
            message: `fast-forward of ${plan.branch} onto origin/develop failed; refusing to run the agent`,
          };
        }
        return { ok: true, branch: plan.branch };
      }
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
    headSha() {
      const result = run(cwd, ["rev-parse", "--verify", "HEAD"]);
      if (result.status !== 0) return { ok: false, message: "could not read HEAD sha" };
      const sha = String(result.stdout || "").trim();
      if (!/^[0-9a-f]{7,40}$/i.test(sha)) return { ok: false, message: "HEAD sha is invalid" };
      return { ok: true, sha };
    },
    workingTreePaths() {
      const status = run(cwd, ["status", "--porcelain=v1", "-b"]);
      if (status.status !== 0) return { ok: false, message: "git status failed" };
      const parsed = parseStatusPorcelain(status.stdout);
      return { ok: true, paths: pathsFromStatusEntries(parsed.entries), dirty: parsed.dirty };
    },
    remoteBranchHead(branch) {
      if (typeof branch !== "string" || branch === "develop" || branch.startsWith("-")) {
        return { ok: false, message: "branch is invalid" };
      }
      const result = run(cwd, ["ls-remote", "--heads", "origin"]);
      if (result.status !== 0) return { ok: false, message: "git ls-remote failed" };
      const needle = `refs/heads/${branch}`;
      for (const line of String(result.stdout || "").split("\n")) {
        const [sha, ref] = line.split("\t");
        if (ref === needle) {
          const value = String(sha || "").trim();
          if (!/^[0-9a-f]{7,40}$/i.test(value)) {
            return { ok: false, message: `remote head for ${branch} is invalid` };
          }
          return { ok: true, sha: value };
        }
      }
      return { ok: true, sha: null };
    },
    isAncestor(ancestorSha, descendantSha) {
      if (
        !/^[0-9a-f]{7,40}$/i.test(String(ancestorSha || "")) ||
        !/^[0-9a-f]{7,40}$/i.test(String(descendantSha || ""))
      ) {
        return { ok: false, message: "sha is invalid for ancestry check" };
      }
      const result = run(cwd, [
        "merge-base",
        "--is-ancestor",
        String(ancestorSha),
        String(descendantSha),
      ]);
      if (result.status === 0) return { ok: true, isAncestor: true };
      if (result.status === 1) return { ok: true, isAncestor: false };
      return { ok: false, message: "merge-base ancestry check failed" };
    },
    commitPaths({ paths, message }) {
      if (!Array.isArray(paths) || paths.length === 0) {
        return { ok: false, message: "commit paths are required" };
      }
      if (typeof message !== "string" || !message.trim()) {
        return { ok: false, message: "commit message is required" };
      }
      const add = run(cwd, ["add", "--", ...paths]);
      if (add.status !== 0) return { ok: false, message: "git add failed" };
      const commit = run(cwd, ["commit", "-m", message]);
      if (commit.status !== 0) return { ok: false, message: "git commit failed" };
      return this.headSha();
    },
    pushBranch(branch) {
      if (typeof branch !== "string" || branch === "develop" || branch.startsWith("-")) {
        return { ok: false, message: "push branch is invalid" };
      }
      const result = run(cwd, ["push", "-u", "origin", branch]);
      if (result.status !== 0) {
        return { ok: false, message: "git push failed" };
      }
      return { ok: true };
    },
    materializeDetachedWorktree(sha) {
      if (!/^[0-9a-f]{7,40}$/i.test(String(sha || ""))) {
        return { ok: false, message: "review sha is invalid" };
      }
      const path = mkdtempSync(join(tmpdir(), "delivery-v2-review-"));
      const added = run(cwd, ["worktree", "add", "--detach", path, String(sha)]);
      if (added.status !== 0) {
        rmSync(path, { recursive: true, force: true });
        return { ok: false, message: "could not check out the exact review SHA" };
      }
      return { ok: true, path, sha: String(sha), files: [] };
    },
    removeWorktree(path) {
      const removed = run(cwd, ["worktree", "remove", "--force", path]);
      rmSync(path, { recursive: true, force: true });
      if (removed.status !== 0) {
        return { ok: false, message: "review worktree could not be removed" };
      }
      return { ok: true };
    },
    checkoutDevelopFastForward() {
      const switched = run(cwd, ["switch", "--", "develop"]);
      if (switched.status !== 0) {
        const checkout = run(cwd, ["checkout", "develop"]);
        if (checkout.status !== 0) return { ok: false, message: "could not switch to develop" };
      }
      const fetched = this.fetch();
      if (!fetched.ok) return fetched;
      const merged = run(cwd, ["merge", "--ff-only", "origin/develop"]);
      if (merged.status !== 0) {
        return { ok: false, message: "fast-forward of develop onto origin/develop failed" };
      }
      return { ok: true, branch: "develop" };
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
