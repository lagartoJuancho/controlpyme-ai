const PILOT_BRANCH = /^issue\/(\d+)-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEGACY_BRANCH = /^feat\/issue-(\d+)-[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isIssueBranch(name, issueNumber) {
  const pilot = PILOT_BRANCH.exec(name);
  if (pilot) return Number(pilot[1]) === issueNumber;
  const legacy = LEGACY_BRANCH.exec(name);
  if (legacy) return Number(legacy[1]) === issueNumber;
  return false;
}

export function issueBranchName(issueNumber, title) {
  const slug = String(title || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return `issue/${issueNumber}-${slug || "work"}`;
}

export function planBranch({
  issueNumber,
  title,
  currentBranch,
  localBranches,
  remoteBranches,
  checkpointBranch = null,
}) {
  const names = new Set([...(localBranches || []), ...(remoteBranches || [])]);
  const matches = [...names].filter((name) => isIssueBranch(name, issueNumber)).sort();

  if (checkpointBranch) {
    if (!isIssueBranch(checkpointBranch, issueNumber)) {
      return {
        action: "stop",
        reason: `checkpoint branch ${checkpointBranch} does not belong to issue #${issueNumber}`,
      };
    }
    if (!names.has(checkpointBranch) && currentBranch !== checkpointBranch) {
      return {
        action: "stop",
        reason: `checkpoint branch ${checkpointBranch} is not present locally or on origin`,
      };
    }
    return branchAction(checkpointBranch, localBranches, remoteBranches, currentBranch);
  }

  if (
    currentBranch &&
    isIssueBranch(currentBranch, issueNumber) &&
    !matches.includes(currentBranch)
  ) {
    matches.push(currentBranch);
    matches.sort();
  }

  if (matches.length > 1) {
    return {
      action: "stop",
      reason: `multiple branches exist for issue #${issueNumber}: ${matches.join(", ")}`,
    };
  }
  if (matches.length === 1) {
    return branchAction(matches[0], localBranches, remoteBranches, currentBranch);
  }
  if (currentBranch === "develop" || currentBranch) {
    return {
      action: "create",
      branch: issueBranchName(issueNumber, title),
      startPoint: "origin/develop",
    };
  }
  return { action: "stop", reason: "detached HEAD; refusing to create a branch" };
}

function branchAction(branch, localBranches, remoteBranches, currentBranch) {
  if (currentBranch === branch || (localBranches || []).includes(branch)) {
    return { action: "switch", branch };
  }
  if ((remoteBranches || []).includes(branch)) {
    return { action: "create-from-remote", branch, startPoint: `origin/${branch}` };
  }
  return { action: "switch", branch };
}

export function argsForPlan(plan) {
  if (!plan || plan.action === "stop") {
    throw new Error("no git command for a stopped branch plan");
  }
  if (plan.branch === "develop" || plan.branch === "origin/develop") {
    throw new Error("refusing to use develop as the work branch");
  }
  if (plan.action === "create") {
    return ["checkout", "--no-track", "-b", plan.branch, "origin/develop"];
  }
  if (plan.action === "create-from-remote") {
    return ["checkout", "--no-track", "-b", plan.branch, `origin/${plan.branch}`];
  }
  if (plan.action === "switch") {
    return ["switch", "--", plan.branch];
  }
  throw new Error(`unsupported branch action: ${plan.action}`);
}

const READ_ONLY_GIT = new Set([
  "remote get-url origin",
  "status --porcelain=v1 -b",
  "rev-parse -q --verify MERGE_HEAD",
  "rev-parse -q --verify REBASE_HEAD",
  "rev-parse --verify origin/develop",
  "fetch origin",
  "branch --list --format=%(refname:short)",
  "ls-remote --heads origin",
  "diff --name-only origin/develop",
]);

function safeBranch(value) {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value) &&
    !value.includes("..") &&
    !value.startsWith("-") &&
    value !== "develop"
  );
}

export function assertGitArgsAllowed(args) {
  if (!Array.isArray(args) || args.length === 0) {
    throw new Error("refusing empty git command");
  }
  const joined = args.join(" ");
  if (
    args.includes("--hard") ||
    args.includes("-B") ||
    args.includes("-C") ||
    args.includes("--force") ||
    args.includes("push") ||
    args.includes("merge") ||
    args.includes("reset") ||
    args.includes("clean")
  ) {
    throw new Error(`refusing destructive git arguments: ${joined}`);
  }
  if (READ_ONLY_GIT.has(joined)) return args;
  if (args[0] === "checkout") {
    const start = args[4];
    const expected =
      args[1] === "--no-track" &&
      args[2] === "-b" &&
      safeBranch(args[3]) &&
      args.length === 5 &&
      (start === "origin/develop" ||
        (typeof start === "string" && start.startsWith("origin/") && safeBranch(start.slice(7))));
    if (!expected) throw new Error(`refusing git checkout arguments: ${joined}`);
    return args;
  }
  if (args[0] === "switch") {
    if (!(args.length === 3 && args[1] === "--" && safeBranch(args[2]))) {
      throw new Error(`refusing git switch arguments: ${joined}`);
    }
    return args;
  }
  throw new Error(`refusing git command: ${joined}`);
}
