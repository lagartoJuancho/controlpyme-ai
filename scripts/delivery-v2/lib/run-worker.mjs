import { classifyAgentFailure, isInfrastructureCheckpoint } from "./agent-failure.mjs";
import { isIssueBranch, planBranch } from "./branch.mjs";
import { observePublishedCi } from "./ci.mjs";
import { CHECKPOINT_VERSION, EXPECTED_REPO, MAX_INFLIGHT_RESTARTS } from "./constants.mjs";
import { evaluateFinalGates } from "./gates.mjs";
import { assessWorkingTree } from "./git.mjs";
import { pullRequestMergeability } from "./github.mjs";
import { tryMechanicalFix } from "./mechanical-fix.mjs";
import { commitCandidateIfNeeded, publishLocalReady } from "./publish.mjs";
import { resolvePersistenceMode } from "./persistence-mode.mjs";
import { buildImplementPrompt, buildRemediationPrompt } from "./prompt.mjs";
import { runIndependentReview } from "./review.mjs";
import { redact, tail } from "./redact.mjs";
import {
  activeDeliveryBlockers,
  rejectionReasons,
  selectImplementableIssue,
} from "./selection.mjs";

export class WorkerInterrupted extends Error {
  constructor() {
    super("delivery worker interrupted");
    this.name = "WorkerInterrupted";
  }
}

const POST_LOCAL_READY_STATES = new Set([
  "LOCAL_READY",
  "PUBLISHING",
  "WAIT_CI",
  "REVIEW",
  "FINAL_GATES",
  "MERGING",
  "DONE",
]);

function isPostLocalReadyState(stateName) {
  return POST_LOCAL_READY_STATES.has(stateName);
}

function readySummary(state, issue) {
  const verification =
    state.persistenceMode === "persistence" ? "pnpm verify:local:persistence" : "pnpm verify:local";
  return [
    "delivery_worker_local_ready",
    "state: LOCAL_READY",
    `issue: #${issue.number} ${issue.title}`,
    `branch: ${state.branch}`,
    `verification: ${verification}`,
    `implementationAttempts: ${state.implementationAttempts}`,
    `remediationAttempts: ${state.remediationAttempts}`,
    `persistenceMode: ${state.persistenceMode}`,
  ].join("\n");
}

function doneSummary(state, issue) {
  return [
    "delivery_worker_done",
    "state: DONE",
    `issue: #${issue.number} ${issue.title}`,
    `branch: ${state.branch}`,
    `mergeSha: ${state.mergeSha || "unknown"}`,
    `pr: #${state.prNumber || "unknown"}`,
  ].join("\n");
}

function nextReadySummary(nextIssue, previousIssue) {
  return [
    "delivery_worker_next_ready",
    "state: NEXT_READY",
    `completed: #${previousIssue.number}`,
    `next: #${nextIssue.number} ${nextIssue.title}`,
  ].join("\n");
}

function blockedSummary(state, issue) {
  return [
    "delivery_worker_blocked",
    "state: BLOCKED",
    `issue: #${issue.number} ${issue.title}`,
    `branch: ${state.branch}`,
    `implementationAttempts: ${state.implementationAttempts}`,
    `remediationAttempts: ${state.remediationAttempts}`,
    `persistenceMode: ${state.persistenceMode}`,
    `reason: ${state.blockedReason || "blocked"}`,
    state.blockedClass ? `failureClass: ${state.blockedClass}` : "",
    state.lastFailure ? `failed command: ${state.lastFailure.command}` : "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function freshCheckpoint(issue, branch, options, now) {
  const withPersistence = Boolean(options.withPersistence);
  return {
    version: CHECKPOINT_VERSION,
    issueNumber: issue.number,
    issueTitle: issue.title,
    branch,
    state: "IMPLEMENTING",
    implementationAttempts: 0,
    remediationAttempts: 0,
    inflightRestarts: 0,
    pushCount: 0,
    cursorInFlight: false,
    phase: "implement",
    persistenceMode: withPersistence ? "persistence" : "base",
    withPersistence,
    publishedHeadSha: null,
    localHeadSha: null,
    reviewedSha: null,
    prNumber: null,
    ci: null,
    verification: null,
    doneArchived: false,
    reviewResult: null,
    reviewFindings: null,
    gates: null,
    mergeSha: null,
    nextIssueNumber: null,
    timestamps: {
      startedAt: now,
      updatedAt: now,
      implementationStartedAt: null,
      verifyStartedAt: null,
      readyAt: null,
      publishedAt: null,
      ciStartedAt: null,
      ciCompletedAt: null,
      reviewedAt: null,
      mergedAt: null,
      doneAt: null,
    },
    lastFailure: null,
    blockedReason: null,
    blockedClass: null,
  };
}

function rememberFailure(state, failure) {
  const failureClass = isFailureClassOf(failure);
  state.lastFailure = {
    command: String(failure.command || "unknown"),
    exitCode: Number.isInteger(failure.exitCode) ? failure.exitCode : 1,
    timedOut: Boolean(failure.timedOut),
    summary: tail(redact(failure.summary || "")),
    class: failureClass,
  };
  state.cursorInFlight = false;
  return failureClass;
}

function isFailureClassOf(failure) {
  if (
    failure?.class === "infrastructure" ||
    failure?.class === "implementation" ||
    failure?.class === "timeout"
  ) {
    return failure.class;
  }
  return classifyAgentFailure(failure);
}

function blockState(state, reason, failureClass = null) {
  state.state = "BLOCKED";
  state.blockedReason = reason;
  state.blockedClass = failureClass;
  state.cursorInFlight = false;
}

async function scheduleRemediation(state, failure, max, deps, options) {
  const mechanical = await tryMechanicalFix({ failure, deps });
  if (mechanical.attempted && mechanical.ok) {
    state.lastFailure = null;
    state.phase = "implement";
    state.state = "LOCAL_VERIFY";
    state.blockedClass = null;
    state.blockedReason = null;
    return true;
  }

  const failureClass = rememberFailure(state, failure);
  if (failureClass === "infrastructure") {
    blockState(state, "agent infrastructure/configuration failure", "infrastructure");
    return false;
  }
  if (state.remediationAttempts >= max) {
    blockState(
      state,
      `remediation limit of ${max} reached after ${state.lastFailure.command}`,
      failureClass,
    );
    state.phase = "remediate";
    return false;
  }
  state.remediationAttempts += 1;
  state.phase = "remediate";
  state.state = "IMPLEMENTING";
  state.blockedClass = null;
  state.blockedReason = null;
  return true;
}

function cursorFailure(result) {
  const summary =
    [result.stderr, result.stdout].filter(Boolean).join("\n") ||
    (result.timedOut ? "agent timed out" : "agent failed");
  return {
    command: "agent",
    exitCode: Number.isInteger(result.exitCode) ? result.exitCode : 1,
    timedOut: Boolean(result.timedOut),
    summary,
    class: classifyAgentFailure({
      timedOut: Boolean(result.timedOut),
      summary,
      stderr: result.stderr,
      stdout: result.stdout,
    }),
  };
}

function ciFailureRecord(summary) {
  return {
    command: "ci",
    exitCode: 1,
    timedOut: false,
    summary: summary || "CI failed",
    class: "implementation",
  };
}

async function runCursorPhase(state, issue, options, deps) {
  const resuming = state.cursorInFlight === true;
  if (resuming) {
    state.inflightRestarts += 1;
    if (state.inflightRestarts > MAX_INFLIGHT_RESTARTS) {
      blockState(state, "interrupted cursor restarts exceeded");
      state.timestamps.updatedAt = deps.now();
      deps.checkpoint.save(state);
      return {
        ok: false,
        blocked: true,
        exitCode: 1,
        timedOut: false,
        stdout: "",
        stderr: "",
        durationMs: 0,
      };
    }
  } else if (state.phase !== "remediate") {
    if (state.implementationAttempts >= options.maxImplementationAttempts) {
      blockState(state, "implementation attempt limit reached");
      state.timestamps.updatedAt = deps.now();
      deps.checkpoint.save(state);
      return {
        ok: false,
        blocked: true,
        exitCode: 1,
        timedOut: false,
        stdout: "",
        stderr: "",
        durationMs: 0,
      };
    }
    state.implementationAttempts += 1;
    state.inflightRestarts = 0;
    state.timestamps.implementationStartedAt = deps.now();
  }

  state.state = "IMPLEMENTING";
  state.cursorInFlight = true;
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);

  const prompt =
    state.phase === "remediate"
      ? buildRemediationPrompt({
          issue,
          repo: EXPECTED_REPO,
          branch: state.branch,
          attempt: state.remediationAttempts,
          maxAttempts: options.maxRemediations,
          failure: state.lastFailure,
        })
      : buildImplementPrompt({ issue, repo: EXPECTED_REPO, branch: state.branch });

  let result;
  try {
    result = await deps.cursor({
      prompt,
      timeoutMs: options.cursorTimeoutMs,
      kind: state.phase,
      attempt:
        state.phase === "remediate" ? state.remediationAttempts : state.implementationAttempts,
    });
  } catch (error) {
    if (error instanceof WorkerInterrupted || error?.name === "WorkerInterrupted") {
      return { interrupted: true, error };
    }
    result = {
      exitCode: 1,
      timedOut: false,
      stdout: "",
      stderr: error instanceof Error ? error.message : String(error),
      durationMs: 0,
    };
  }

  state.cursorInFlight = false;
  state.inflightRestarts = 0;
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  deps.log(
    redact(
      `agent kind=${state.phase} exit=${result.exitCode} timedOut=${Boolean(result.timedOut)} durationMs=${result.durationMs ?? 0}`,
    ),
  );
  return {
    ...result,
    ok: result.exitCode === 0 && !result.timedOut,
    blocked: false,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
  };
}

async function invalidatePublishArtifacts(state) {
  state.publishedHeadSha = null;
  state.reviewedSha = null;
  state.reviewResult = null;
  state.reviewFindings = null;
  state.ci = null;
  state.gates = null;
}

async function revalidateActiveIssue(state, deps) {
  if (typeof deps.github.getIssue !== "function") {
    return { ok: false, reason: "could not revalidate the active issue" };
  }
  const fetched = await deps.github.getIssue(state.issueNumber);
  if (!fetched.ok) {
    return { ok: false, reason: fetched.message || "could not revalidate the active issue" };
  }
  if (!fetched.issue || fetched.issue.number !== state.issueNumber) {
    return {
      ok: false,
      reason: `active issue #${state.issueNumber} no longer matches the checkpoint`,
    };
  }
  const reasons = activeDeliveryBlockers(fetched.issue);
  if (reasons.length > 0) {
    return { ok: false, reason: `issue is not mergeable: ${reasons.join("; ")}` };
  }
  return { ok: true, issue: fetched.issue };
}

async function runPublishPhase(state, issue, options, deps) {
  state.state = "PUBLISHING";
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  const published = await publishLocalReady({ state, issue, deps, options });
  if (published.verifyRequired) {
    state.verification = null;
    state.state = "LOCAL_VERIFY";
    state.timestamps.updatedAt = deps.now();
    deps.checkpoint.save(state);
    return { ok: true, verifyRequired: true };
  }
  if (!published.ok) {
    if (published.block) {
      blockState(state, published.reason || "publish blocked");
    }
    return { ok: false, blocked: Boolean(published.block), reason: published.reason };
  }
  state.state = "WAIT_CI";
  state.timestamps.publishedAt = state.timestamps.publishedAt || deps.now();
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  return { ok: true, ...published };
}

async function runCiPhase(state, issue, options, deps) {
  state.state = "WAIT_CI";
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  const observed = await observePublishedCi({ state, deps, options });
  if (!observed.ok) {
    if (observed.block) {
      blockState(
        state,
        observed.reason || "CI blocked",
        observed.conclusion === "infrastructure" ? "infrastructure" : null,
      );
    }
    return { ...observed, blocked: Boolean(observed.block) };
  }
  state.timestamps.ciCompletedAt = deps.now();
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  if (observed.conclusion === "failure") {
    await invalidatePublishArtifacts(state);
    state.state = "LOCAL_VERIFY";
    state.phase = "remediate";
    const scheduled = await scheduleRemediation(
      state,
      ciFailureRecord(observed.summary),
      options.maxRemediations,
      deps,
      options,
    );
    state.timestamps.updatedAt = deps.now();
    deps.checkpoint.save(state);
    return { ok: false, remediate: scheduled, blocked: !scheduled };
  }
  state.state = "REVIEW";
  return observed;
}

async function runReviewPhase(state, issue, options, deps) {
  state.state = "REVIEW";
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);

  const head = await deps.git.headSha();
  if (head.ok && state.publishedHeadSha && head.sha !== state.publishedHeadSha) {
    state.reviewResult = null;
    state.reviewedSha = null;
    state.reviewFindings = null;
  }

  const reviewed = await runIndependentReview({ state, issue, options, deps });
  if (!reviewed.ok) {
    if (reviewed.block) blockState(state, reviewed.reason || "review blocked");
    return { ok: false, blocked: Boolean(reviewed.block), reason: reviewed.reason };
  }
  if (reviewed.result === "HUMAN_REQUIRED") {
    blockState(state, "independent review requires human decision");
    return { ok: false, blocked: true };
  }
  if (reviewed.result === "CHANGES_REQUIRED") {
    await invalidatePublishArtifacts(state);
    state.state = "LOCAL_VERIFY";
    state.phase = "remediate";
    const scheduled = await scheduleRemediation(
      state,
      {
        command: "review",
        exitCode: 1,
        timedOut: false,
        summary: (reviewed.findings || []).join("; ") || "review requested changes",
        class: "implementation",
      },
      options.maxRemediations,
      deps,
      options,
    );
    state.timestamps.updatedAt = deps.now();
    deps.checkpoint.save(state);
    return { ok: false, remediate: scheduled, blocked: !scheduled };
  }
  state.state = "FINAL_GATES";
  return reviewed;
}

async function runFinalGatesPhase(state, issue, deps) {
  state.state = "FINAL_GATES";
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);

  const current = await revalidateActiveIssue(state, deps);
  if (!current.ok) {
    blockState(state, current.reason || "active issue failed revalidation");
    return { ok: false, blocked: true };
  }

  const gates = evaluateFinalGates({ state, issue: current.issue });
  if (!gates.ok) {
    blockState(state, gates.reason || "final gates failed");
    return { ok: false, blocked: true, gates: gates.gates };
  }
  state.state = "MERGING";
  return gates;
}

async function runMergePhase(state, issue, deps) {
  state.state = "MERGING";
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);

  const current = await revalidateActiveIssue(state, deps);
  if (!current.ok) {
    blockState(state, current.reason || "active issue failed revalidation before merge");
    return { ok: false, blocked: true };
  }
  issue = current.issue;

  const sha = state.publishedHeadSha;
  if (!sha || state.reviewedSha !== sha || state.reviewResult !== "APPROVE") {
    blockState(state, "merge rejected: review is not APPROVE for published SHA");
    return { ok: false, blocked: true };
  }
  if (state.ci?.conclusion !== "success" || state.ci?.sha !== sha) {
    blockState(state, "merge rejected: CI is not success for published SHA");
    return { ok: false, blocked: true };
  }

  const gates = evaluateFinalGates({ state, issue });
  if (!gates.ok) {
    blockState(state, gates.reason || "merge rejected: final gates incomplete");
    return { ok: false, blocked: true };
  }

  const prView = await deps.github.getPullRequest(state.prNumber);
  if (!prView.ok) {
    blockState(state, prView.message || "could not read pull request before merge");
    return { ok: false, blocked: true };
  }
  if (prView.pullRequest.headRefOid !== sha) {
    blockState(
      state,
      `merge rejected: PR head ${prView.pullRequest.headRefOid} changed from reviewed ${sha}`,
    );
    return { ok: false, blocked: true };
  }
  const mergeable = pullRequestMergeability(prView.pullRequest);
  if (!mergeable.ok) {
    blockState(state, `merge rejected: ${mergeable.message}`);
    return { ok: false, blocked: true };
  }

  const merged = await deps.github.squashMergePullRequest({
    prNumber: state.prNumber,
    headSha: sha,
  });
  if (!merged.ok || !merged.mergeSha || merged.mergeSha === sha) {
    blockState(
      state,
      merged.message || "squash merge did not confirm a merge SHA distinct from the reviewed head",
    );
    return { ok: false, blocked: true };
  }

  state.mergeSha = merged.mergeSha;
  state.state = "DONE";
  state.timestamps.mergedAt = deps.now();
  state.timestamps.doneAt = deps.now();
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  return { ok: true, merged };
}

async function archiveCompletedOnce(state, deps) {
  if (state.doneArchived) return { ok: true, reused: true };
  if (typeof deps.checkpoint.archive !== "function") {
    return { ok: false, message: "completed checkpoint could not be archived" };
  }
  const archived = await deps.checkpoint.archive(state, { suffix: "done" });
  if (!archived.ok) return archived;
  state.doneArchived = true;
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  return archived;
}

async function finishDeliveryCycle(state, issue, options, deps, finish) {
  state.state = "DONE";
  state.timestamps.doneAt = state.timestamps.doneAt || deps.now();
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);

  const ff = await deps.git.checkoutDevelopFastForward();
  if (!ff.ok) {
    return finish(1, "BLOCKED", ff.message || "develop fast-forward failed after merge");
  }

  const listed = await deps.github.listOpenIssues();
  if (!listed.ok) {
    return finish(1, "BLOCKED", listed.message || "could not list issues for next Ready");
  }
  const decision = selectImplementableIssue(
    (listed.issues || []).filter((candidate) => candidate.number !== issue.number),
  );
  if (!decision.ok) {
    state.timestamps.updatedAt = deps.now();
    deps.checkpoint.save(state);
    return finish(0, "DONE", `${doneSummary(state, issue)}\nnext: none (${decision.message})`);
  }

  state.state = "NEXT_READY";
  state.nextIssueNumber = decision.issue.number;
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);

  if (typeof deps.github.closeIssueIfOpen === "function") {
    const closed = await deps.github.closeIssueIfOpen(issue.number);
    if (!closed.ok) {
      deps.log(`issue close after merge skipped: ${closed.message || "failed"}`);
    }
  }

  return finish(0, "NEXT_READY", nextReadySummary(decision.issue, issue));
}

export async function runDeliveryWorker(options, deps) {
  const sleep =
    typeof deps.sleep === "function"
      ? deps.sleep
      : async (ms) => {
          await new Promise((resolve) => setTimeout(resolve, ms));
        };
  const workerDeps = { ...deps, sleep };

  const finish = (exitCode, state, message) => {
    const text = redact(message);
    if (exitCode === 0) workerDeps.log(text);
    else workerDeps.err(text);
    return { exitCode, state, summary: text };
  };

  const preflight = await workerDeps.preflight();
  if (!preflight.ok) {
    return finish(1, "IDLE", ["preflight failed", ...(preflight.lines || [])].join("\n"));
  }

  const snapshot = await workerDeps.git.inspect();
  if (!snapshot.ok) return finish(1, "IDLE", snapshot.message);
  if (snapshot.repo !== EXPECTED_REPO) {
    return finish(1, "IDLE", `repository is ${snapshot.repo}, expected ${EXPECTED_REPO}`);
  }

  const fetched = await workerDeps.git.fetch();
  if (!fetched.ok) return finish(1, "IDLE", fetched.message || "git fetch origin failed");

  let loaded = workerDeps.checkpoint.load();
  if (loaded.corrupt) return finish(1, "BLOCKED", loaded.message || "checkpoint is invalid");

  if (loaded.value?.state === "BLOCKED" && isInfrastructureCheckpoint(loaded.value)) {
    if (typeof workerDeps.checkpoint.archive !== "function") {
      return finish(1, "BLOCKED", "blocked checkpoint could not be archived");
    }
    const archived = workerDeps.checkpoint.archive(loaded.value);
    if (!archived.ok) {
      return finish(1, "BLOCKED", archived.message || "blocked checkpoint could not be archived");
    }
    workerDeps.log(`archived infrastructure checkpoint: ${archived.path}`);
    loaded = { corrupt: false, value: null };
  }

  const tree = assessWorkingTree(snapshot, loaded.value);
  if (!tree.ok) return finish(1, "IDLE", tree.message);

  if (loaded.value?.state === "BLOCKED") {
    return finish(
      1,
      "BLOCKED",
      `checkpoint is BLOCKED for issue #${loaded.value.issueNumber} on ${loaded.value.branch}: ${loaded.value.blockedReason || "blocked"}`,
    );
  }

  const terminalCycle =
    loaded.value && (loaded.value.state === "DONE" || loaded.value.state === "NEXT_READY");
  if (terminalCycle && (!options.issue || options.issue === loaded.value.issueNumber)) {
    if (loaded.value.state === "NEXT_READY") {
      const nextLabel = loaded.value.nextIssueNumber ? `#${loaded.value.nextIssueNumber}` : "none";
      return finish(
        0,
        "NEXT_READY",
        [
          "delivery_worker_next_ready",
          "state: NEXT_READY",
          `completed: #${loaded.value.issueNumber}`,
          `next: ${nextLabel}`,
        ].join("\n"),
      );
    }
    return finishDeliveryCycle(
      loaded.value,
      {
        number: loaded.value.issueNumber,
        title: loaded.value.issueTitle,
        state: "OPEN",
        labels: [],
        body: "completed delivery cycle",
      },
      options,
      workerDeps,
      finish,
    );
  }
  if (terminalCycle && options.issue && options.issue !== loaded.value.issueNumber) {
    if (loaded.value.nextIssueNumber == null || options.issue !== loaded.value.nextIssueNumber) {
      return finish(
        1,
        "BLOCKED",
        `checkpoint is for issue #${loaded.value.issueNumber}; refusing to switch to #${options.issue}`,
      );
    }
    const archived = await archiveCompletedOnce(loaded.value, workerDeps);
    if (!archived.ok) {
      return finish(1, "BLOCKED", archived.message || "completed checkpoint could not be archived");
    }
    loaded = { corrupt: false, value: null };
  }

  if (options.issue && loaded.value && loaded.value.issueNumber !== options.issue) {
    return finish(
      1,
      "BLOCKED",
      `checkpoint is for issue #${loaded.value.issueNumber}; refusing to switch to #${options.issue}`,
    );
  }

  const selected = await selectIssue(options, loaded.value, workerDeps);
  if (!selected.ok) return finish(selected.exitCode, selected.state, selected.message);
  const issue = selected.issue;
  if (!String(issue.title || "").trim()) return finish(1, "IDLE", "issue title is empty");

  const branches = await workerDeps.git.listBranches();
  if (!branches.ok) return finish(1, "BLOCKED", branches.message);
  const focus = existingIssueBranch({
    issueNumber: issue.number,
    currentBranch: snapshot.branch,
    localBranches: branches.local,
    remoteBranches: branches.remote,
    checkpointBranch: loaded.value?.branch ?? null,
  });
  const branchRelations = {};
  let openPullRequests = [];
  const resumePostPublish =
    loaded.value &&
    loaded.value.issueNumber === issue.number &&
    isPostLocalReadyState(loaded.value.state);

  if (focus) {
    if (typeof workerDeps.git.branchRelation !== "function") {
      return finish(
        1,
        "BLOCKED",
        `branch ${focus} relationship to origin/develop is unknown; refusing to run the agent`,
      );
    }
    const relation = await workerDeps.git.branchRelation(focus);
    if (!relation.ok) return finish(1, "BLOCKED", relation.message);
    branchRelations[focus] = relation.relation;
    if (typeof workerDeps.github.listOpenPullRequestsForHead !== "function") {
      return finish(1, "BLOCKED", `could not list open pull requests for ${focus}`);
    }
    const listed = await workerDeps.github.listOpenPullRequestsForHead(focus);
    if (!listed.ok) return finish(1, "BLOCKED", listed.message);
    openPullRequests = listed.pullRequests || [];
  }

  let plan = planBranch({
    issueNumber: issue.number,
    title: issue.title,
    currentBranch: snapshot.branch,
    localBranches: branches.local,
    remoteBranches: branches.remote,
    checkpointBranch: loaded.value?.branch ?? null,
    branchRelations,
    openPullRequests,
  });

  if (
    resumePostPublish &&
    plan.action === "stop" &&
    typeof plan.reason === "string" &&
    plan.reason.includes("diverged")
  ) {
    const branch = loaded.value.branch;
    if (snapshot.dirty && branch !== snapshot.branch) {
      return finish(1, "IDLE", "working tree is dirty; refusing to switch branches");
    }
    const checkout =
      snapshot.branch === branch
        ? { action: "switch", branch }
        : branches.local.includes(branch)
          ? { action: "switch", branch }
          : branches.remote.includes(branch)
            ? { action: "create-from-remote", branch, startPoint: `origin/${branch}` }
            : null;
    if (checkout) {
      plan = { ...checkout, pullRequests: openPullRequests.map((pr) => pr.number) };
    }
  }

  if (plan.action === "stop") return finish(1, "BLOCKED", plan.reason);
  if ((plan.pullRequests || []).length > 0) {
    workerDeps.log(
      `existing branch ${plan.branch} open PR ${plan.pullRequests.map((number) => `#${number}`).join(", ")}`,
    );
  }
  if (plan.action === "fast-forward" && !resumePostPublish) {
    workerDeps.log(`fast-forward ${plan.branch} onto origin/develop`);
  }
  if (snapshot.dirty && plan.branch !== snapshot.branch && !resumePostPublish) {
    return finish(1, "IDLE", "working tree is dirty; refusing to switch branches");
  }
  if (plan.action === "create" && !(await workerDeps.git.hasOriginDevelop())) {
    return finish(1, "BLOCKED", "origin/develop is not available");
  }
  const applied = await workerDeps.git.applyBranchPlan(plan);
  if (!applied.ok) return finish(1, "BLOCKED", applied.message);
  if (applied.branch === "develop") return finish(1, "BLOCKED", "refusing to work on develop");

  const resumed =
    loaded.value &&
    loaded.value.issueNumber === issue.number &&
    loaded.value.branch === applied.branch
      ? loaded.value
      : null;

  let state = resumed || freshCheckpoint(issue, applied.branch, options, workerDeps.now());
  if (!resumed) workerDeps.checkpoint.save(state);
  if (options.withPersistence) {
    state.withPersistence = true;
    state.persistenceMode = "persistence";
  }
  state.issueTitle = issue.title;
  state.branch = applied.branch;

  if (resumed?.state === "LOCAL_READY" && snapshot.dirty) {
    state.state = "LOCAL_VERIFY";
  }

  const maxSteps =
    options.maxRemediations + options.maxImplementationAttempts + options.maxPushes + 24;
  for (let step = 0; step < maxSteps; step += 1) {
    state.timestamps.updatedAt = workerDeps.now();

    if (state.state === "IMPLEMENTING") {
      const cursorResult = await runCursorPhase(state, issue, options, workerDeps);
      if (cursorResult.interrupted) throw cursorResult.error;
      if (cursorResult.blocked) return finish(1, "BLOCKED", blockedSummary(state, issue));
      if (!cursorResult.ok) {
        const scheduled = await scheduleRemediation(
          state,
          cursorFailure(cursorResult),
          options.maxRemediations,
          workerDeps,
          options,
        );
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        if (!scheduled) return finish(1, "BLOCKED", blockedSummary(state, issue));
        continue;
      }
      const changes = await workerDeps.git.hasChangesVsBase();
      if (!changes.ok) return finish(1, "BLOCKED", changes.message);
      if (!changes.changed) {
        const scheduled = await scheduleRemediation(
          state,
          {
            command: "agent",
            exitCode: 0,
            timedOut: false,
            summary: "agent exited 0 but produced no changes against origin/develop",
          },
          options.maxRemediations,
          workerDeps,
          options,
        );
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        if (!scheduled) return finish(1, "BLOCKED", blockedSummary(state, issue));
        continue;
      }
      state.state = "LOCAL_VERIFY";
      state.phase = "implement";
      state.lastFailure = null;
      workerDeps.checkpoint.save(state);
      continue;
    }

    if (state.state === "LOCAL_VERIFY") {
      const paths = await workerDeps.git.changedPaths();
      if (!paths.ok) return finish(1, "BLOCKED", paths.message);
      const mode = resolvePersistenceMode({
        explicit: Boolean(options.withPersistence || state.withPersistence),
        labels: issue.labels,
        changedPaths: paths.paths,
      });
      state.persistenceMode = mode;
      if (mode === "persistence") state.withPersistence = true;
      const prepared = await commitCandidateIfNeeded({
        state,
        issue,
        deps: workerDeps,
      });
      if (!prepared.ok) {
        if (prepared.block) {
          blockState(state, prepared.reason || "could not prepare the candidate commit");
        }
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      state.timestamps.verifyStartedAt = workerDeps.now();
      state.timestamps.updatedAt = workerDeps.now();
      workerDeps.checkpoint.save(state);
      const verified = await workerDeps.verify({
        withPersistence: state.persistenceMode === "persistence",
      });
      if (verified.ok) {
        const head = await workerDeps.git.headSha();
        if (!head.ok || typeof head.sha !== "string" || !head.sha) {
          blockState(state, head.message || "local verification passed without a HEAD SHA");
          state.timestamps.updatedAt = workerDeps.now();
          workerDeps.checkpoint.save(state);
          return finish(1, "BLOCKED", blockedSummary(state, issue));
        }
        state.localHeadSha = head.sha;
        state.verification = {
          ok: true,
          sha: head.sha,
          command: verified.command || "pnpm verify:local",
          mode: state.persistenceMode,
        };
        state.state = "LOCAL_READY";
        state.timestamps.readyAt = workerDeps.now();
        state.timestamps.updatedAt = workerDeps.now();
        state.lastFailure = null;
        state.blockedReason = null;
        workerDeps.checkpoint.save(state);
        continue;
      }
      state.verification = null;
      const scheduled = await scheduleRemediation(
        state,
        {
          command: verified.command,
          exitCode: Number.isInteger(verified.exitCode) ? verified.exitCode : 1,
          timedOut: Boolean(verified.timedOut),
          summary: verified.output || "verification failed",
        },
        options.maxRemediations,
        workerDeps,
        options,
      );
      state.timestamps.updatedAt = workerDeps.now();
      workerDeps.checkpoint.save(state);
      if (!scheduled) return finish(1, "BLOCKED", blockedSummary(state, issue));
      continue;
    }

    if (state.state === "LOCAL_READY" || state.state === "PUBLISHING") {
      const published = await runPublishPhase(state, issue, options, workerDeps);
      if (!published.ok) {
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        if (published.blocked) return finish(1, "BLOCKED", blockedSummary(state, issue));
        return finish(1, "BLOCKED", published.reason || "publish failed");
      }
      continue;
    }

    if (state.state === "WAIT_CI") {
      const ci = await runCiPhase(state, issue, options, workerDeps);
      if (ci.blocked) {
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      if (ci.remediate === false) {
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      if (!ci.ok && ci.remediate) continue;
      continue;
    }

    if (state.state === "REVIEW") {
      const review = await runReviewPhase(state, issue, options, workerDeps);
      if (review.blocked) {
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      if (review.remediate === false) {
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      if (!review.ok && review.remediate) continue;
      continue;
    }

    if (state.state === "FINAL_GATES") {
      const gates = await runFinalGatesPhase(state, issue, workerDeps);
      if (gates.blocked) {
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      continue;
    }

    if (state.state === "MERGING") {
      const merged = await runMergePhase(state, issue, workerDeps);
      if (merged.blocked) {
        state.timestamps.updatedAt = workerDeps.now();
        workerDeps.checkpoint.save(state);
        return finish(1, "BLOCKED", blockedSummary(state, issue));
      }
      return finishDeliveryCycle(state, issue, options, workerDeps, finish);
    }

    return finish(1, "BLOCKED", `unexpected state ${state.state}`);
  }

  blockState(state, "worker step guard tripped");
  state.timestamps.updatedAt = workerDeps.now();
  workerDeps.checkpoint.save(state);
  return finish(1, "BLOCKED", blockedSummary(state, issue));
}

function existingIssueBranch({
  issueNumber,
  currentBranch,
  localBranches,
  remoteBranches,
  checkpointBranch,
}) {
  if (checkpointBranch && isIssueBranch(checkpointBranch, issueNumber)) return checkpointBranch;
  const names = new Set([...(localBranches || []), ...(remoteBranches || [])]);
  const matches = [...names].filter((name) => isIssueBranch(name, issueNumber)).sort();
  if (
    currentBranch &&
    isIssueBranch(currentBranch, issueNumber) &&
    !matches.includes(currentBranch)
  ) {
    matches.push(currentBranch);
    matches.sort();
  }
  return matches.length === 1 ? matches[0] : null;
}

async function selectIssue(options, checkpoint, deps) {
  const issueNumber = options.issue ?? checkpoint?.issueNumber ?? null;
  if (issueNumber != null) {
    const fetchedIssue = await deps.github.getIssue(issueNumber);
    if (!fetchedIssue.ok) {
      return { ok: false, exitCode: 1, state: "IDLE", message: fetchedIssue.message };
    }
    if (!fetchedIssue.issue) {
      return {
        ok: false,
        exitCode: 1,
        state: "IDLE",
        message: `issue #${issueNumber} was not found`,
      };
    }
    const resumingDelivery =
      checkpoint &&
      checkpoint.issueNumber === issueNumber &&
      isPostLocalReadyState(checkpoint.state);
    const reasons = rejectionReasons(fetchedIssue.issue, {
      requireBody: true,
      requireReady: !resumingDelivery,
    });
    if (reasons.length > 0) {
      const message = `issue #${issueNumber} is not implementable: ${reasons.join("; ")}`;
      if (checkpoint && checkpoint.issueNumber === issueNumber) {
        checkpoint.state = "BLOCKED";
        checkpoint.blockedReason = message;
        checkpoint.cursorInFlight = false;
        checkpoint.timestamps.updatedAt = deps.now();
        deps.checkpoint.save(checkpoint);
        return { ok: false, exitCode: 1, state: "BLOCKED", message };
      }
      return { ok: false, exitCode: 1, state: "IDLE", message };
    }
    return { ok: true, issue: fetchedIssue.issue };
  }

  const listed = await deps.github.listOpenIssues();
  if (!listed.ok) return { ok: false, exitCode: 1, state: "IDLE", message: listed.message };
  const decision = selectImplementableIssue(listed.issues);
  if (!decision.ok) {
    const state = decision.code === "AMBIGUOUS" ? "BLOCKED" : "IDLE";
    const candidates = decision.numbers
      ? `\ncandidates: ${decision.numbers.map((number) => `#${number}`).join(", ")}`
      : "";
    return { ok: false, exitCode: 1, state, message: `${decision.message}${candidates}` };
  }
  const full = await deps.github.getIssue(decision.issue.number);
  if (!full.ok) return { ok: false, exitCode: 1, state: "IDLE", message: full.message };
  if (!full.issue) {
    return { ok: false, exitCode: 1, state: "IDLE", message: "selected issue disappeared" };
  }
  const reasons = rejectionReasons(full.issue, { requireBody: true });
  if (reasons.length > 0) {
    return {
      ok: false,
      exitCode: 1,
      state: "IDLE",
      message: `issue #${full.issue.number} is not implementable: ${reasons.join("; ")}`,
    };
  }
  return { ok: true, issue: full.issue };
}
