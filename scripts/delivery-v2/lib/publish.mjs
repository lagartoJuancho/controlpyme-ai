import { REJECTED_PUBLISH_PATH_PATTERNS } from "./constants.mjs";

export function isRejectedPublishPath(path) {
  const value = String(path || "").replace(/^\.\//, "");
  return REJECTED_PUBLISH_PATH_PATTERNS.some((pattern) => pattern.test(value));
}

export function classifyPublishPaths(paths) {
  const accepted = [];
  const rejected = [];
  for (const path of paths || []) {
    if (isRejectedPublishPath(path)) rejected.push(path);
    else accepted.push(path);
  }
  return { accepted, rejected };
}

export function buildCommitMessage({ issueNumber, title, headShaHint = null }) {
  const shortTitle = String(title || "work")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 72);
  const lines = [`Implement #${issueNumber}: ${shortTitle}`, "", `Closes #${issueNumber}`];
  if (headShaHint) lines.push(`Local HEAD before commit: ${headShaHint}`);
  return lines.join("\n");
}

export function buildPullRequestBody({ issue, branch, headSha }) {
  return [
    "CPY_AUTOREVIEW: ENABLED",
    `CPY_TASK: #${issue.number}`,
    "CPY_AUTOMATION: CURSOR",
    "",
    "## Contract",
    `Delivery v2 local worker publication for #${issue.number}.`,
    "",
    "## Baseline references",
    "CPY-BASE-14 (Ready/DoR/DoD, independent review, quality gates).",
    "",
    "## Architecture delta",
    "NONE",
    "",
    "## Files changed",
    `Branch \`${branch}\` at \`${headSha}\`.`,
    "",
    "## Tests",
    "Local verification passed before push (`pnpm verify:local` or persistence variant).",
    "",
    "## Known failures",
    "NONE",
    "",
    "## Out of scope",
    "As defined by the linked issue.",
    "",
    "## Architectural decisions",
    "NONE",
    "",
    "## Review status",
    "READY FOR REVIEW",
    "",
    `Implements #${issue.number}`,
  ].join("\n");
}

export function verificationMatchesHead(state) {
  const evidence = state?.verification;
  return Boolean(
    evidence &&
    evidence.ok === true &&
    evidence.mode === state.persistenceMode &&
    typeof evidence.sha === "string" &&
    evidence.sha.length > 0 &&
    evidence.sha === state.localHeadSha,
  );
}

/**
 * Create the candidate commit when the tree is dirty. Does not push.
 * A new commit invalidates verification evidence for any other SHA.
 */
export async function commitCandidateIfNeeded({ state, issue, deps }) {
  const status = await deps.git.workingTreePaths();
  if (!status.ok) {
    return { ok: false, block: true, reason: status.message || "could not read working tree" };
  }
  if (status.paths.length === 0) {
    const head = await deps.git.headSha();
    if (!head.ok || !head.sha) {
      return { ok: false, block: true, reason: head.message || "could not read HEAD" };
    }
    state.localHeadSha = head.sha;
    return { ok: true, committed: false, headSha: head.sha };
  }

  const classified = classifyPublishPaths(status.paths);
  if (classified.rejected.length > 0) {
    return {
      ok: false,
      block: true,
      reason: `unexpected publish paths: ${classified.rejected.join(", ")}`,
    };
  }
  if (classified.accepted.length === 0) {
    return { ok: false, block: true, reason: "working tree has only rejected paths" };
  }
  const committed = await deps.git.commitPaths({
    paths: classified.accepted,
    message: buildCommitMessage({ issueNumber: issue.number, title: issue.title }),
  });
  if (!committed.ok) {
    return { ok: false, block: true, reason: committed.message || "commit failed" };
  }
  const after = await deps.git.headSha();
  if (!after.ok || !after.sha) {
    return { ok: false, block: true, reason: after.message || "HEAD missing after commit" };
  }
  state.localHeadSha = after.sha;
  if (state.verification?.sha !== after.sha) state.verification = null;
  return { ok: true, committed: true, headSha: after.sha };
}

/**
 * Publish LOCAL_READY work: commit the candidate if needed, then push only the
 * SHA that already has successful local verification. Idempotent for that SHA.
 */
export async function publishLocalReady({ state, issue, deps, options }) {
  const maxPushes = options.maxPushes ?? 3;

  const prepared = await commitCandidateIfNeeded({ state, issue, deps });
  if (!prepared.ok) return prepared;

  if (!verificationMatchesHead(state)) {
    state.verification = null;
    return {
      ok: false,
      verifyRequired: true,
      block: false,
      headSha: state.localHeadSha,
      reason: `local verification evidence does not match candidate HEAD ${state.localHeadSha}`,
    };
  }

  if (state.publishedHeadSha && state.prNumber && state.publishedHeadSha === state.localHeadSha) {
    const existing = await deps.github.listOpenPullRequestsForHead(state.branch);
    if (!existing.ok) {
      return { ok: false, block: true, reason: existing.message || "could not list PRs" };
    }
    const match = (existing.pullRequests || []).find((pr) => pr.number === state.prNumber);
    if (match || (existing.pullRequests || []).length === 1) {
      if (!match && existing.pullRequests[0]) state.prNumber = existing.pullRequests[0].number;
      return { ok: true, reused: true, headSha: state.localHeadSha, prNumber: state.prNumber };
    }
  }

  const remote = await deps.git.remoteBranchHead(state.branch);
  if (!remote.ok) {
    return { ok: false, block: true, reason: remote.message || "could not read remote head" };
  }
  if (
    remote.sha &&
    state.publishedHeadSha &&
    remote.sha !== state.publishedHeadSha &&
    remote.sha !== state.localHeadSha
  ) {
    return {
      ok: false,
      block: true,
      reason: `remote head moved to ${remote.sha}; refusing non-fast-forward publish`,
    };
  }
  if (remote.sha && remote.sha !== state.localHeadSha) {
    const ancestor = await deps.git.isAncestor(remote.sha, state.localHeadSha);
    if (!ancestor.ok) {
      return { ok: false, block: true, reason: ancestor.message || "could not compare remotes" };
    }
    if (!ancestor.isAncestor && remote.sha !== state.localHeadSha) {
      return {
        ok: false,
        block: true,
        reason: `remote head ${remote.sha} is not an ancestor of local ${state.localHeadSha}`,
      };
    }
  }

  if (state.publishedHeadSha === state.localHeadSha && state.prNumber) {
    return { ok: true, reused: true, headSha: state.localHeadSha, prNumber: state.prNumber };
  }

  if ((state.pushCount || 0) >= maxPushes) {
    return {
      ok: false,
      block: true,
      reason: `push limit of ${maxPushes} reached`,
    };
  }

  if (remote.sha !== state.localHeadSha) {
    const pushed = await deps.git.pushBranch(state.branch);
    if (!pushed.ok) {
      return { ok: false, block: true, reason: pushed.message || "push failed" };
    }
    state.pushCount = (state.pushCount || 0) + 1;
  }

  state.publishedHeadSha = state.localHeadSha;
  state.reviewedSha = null;
  state.reviewResult = null;
  state.reviewFindings = null;
  state.ci = {
    sha: state.publishedHeadSha,
    conclusion: "pending",
    observedAt: deps.now(),
    rerunAttempted: false,
  };

  let prNumber = state.prNumber;
  const listed = await deps.github.listOpenPullRequestsForHead(state.branch);
  if (!listed.ok) return { ok: false, block: true, reason: listed.message || "PR list failed" };
  const open = listed.pullRequests || [];
  if (open.length > 1) {
    return {
      ok: false,
      block: true,
      reason: `multiple open PRs for ${state.branch}: ${open.map((pr) => `#${pr.number}`).join(", ")}`,
    };
  }
  if (open.length === 1) {
    prNumber = open[0].number;
  } else {
    const created = await deps.github.createPullRequest({
      head: state.branch,
      base: "develop",
      title: `${issue.title} (#${issue.number})`,
      body: buildPullRequestBody({
        issue,
        branch: state.branch,
        headSha: state.publishedHeadSha,
      }),
    });
    if (!created.ok) {
      return { ok: false, block: true, reason: created.message || "PR create failed" };
    }
    prNumber = created.number;
  }

  state.prNumber = prNumber;
  state.timestamps.publishedAt = deps.now();
  return { ok: true, reused: false, headSha: state.publishedHeadSha, prNumber };
}
