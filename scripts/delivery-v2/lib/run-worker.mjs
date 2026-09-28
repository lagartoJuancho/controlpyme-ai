import { EXPECTED_REPO, MAX_INFLIGHT_RESTARTS } from "./constants.mjs";
import { assessWorkingTree } from "./git.mjs";
import { planBranch } from "./branch.mjs";
import { rejectionReasons, selectImplementableIssue } from "./selection.mjs";
import { resolvePersistenceMode } from "./persistence-mode.mjs";
import { buildImplementPrompt, buildRemediationPrompt } from "./prompt.mjs";
import { redact, tail } from "./redact.mjs";

export class WorkerInterrupted extends Error {
  constructor() {
    super("delivery worker interrupted");
    this.name = "WorkerInterrupted";
  }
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
    "push: not performed",
    "pull request: not created",
    "merge: not performed",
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
    state.lastFailure ? `failed command: ${state.lastFailure.command}` : "",
    "push: not performed",
    "pull request: not created",
    "merge: not performed",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function freshCheckpoint(issue, branch, options, now) {
  const withPersistence = Boolean(options.withPersistence);
  return {
    version: 1,
    issueNumber: issue.number,
    issueTitle: issue.title,
    branch,
    state: "IMPLEMENTING",
    implementationAttempts: 0,
    remediationAttempts: 0,
    inflightRestarts: 0,
    cursorInFlight: false,
    phase: "implement",
    persistenceMode: withPersistence ? "persistence" : "base",
    withPersistence,
    timestamps: {
      startedAt: now,
      updatedAt: now,
      implementationStartedAt: null,
      verifyStartedAt: null,
      readyAt: null,
    },
    lastFailure: null,
    blockedReason: null,
  };
}

function scheduleRemediation(state, failure, max) {
  state.lastFailure = {
    command: String(failure.command || "unknown"),
    exitCode: Number.isInteger(failure.exitCode) ? failure.exitCode : 1,
    timedOut: Boolean(failure.timedOut),
    summary: tail(redact(failure.summary || "")),
  };
  state.cursorInFlight = false;
  if (state.remediationAttempts >= max) {
    state.state = "BLOCKED";
    state.phase = "remediate";
    state.blockedReason = `remediation limit of ${max} reached after ${state.lastFailure.command}`;
    return false;
  }
  state.remediationAttempts += 1;
  state.phase = "remediate";
  state.state = "IMPLEMENTING";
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
  };
}

async function runCursorPhase(state, issue, options, deps) {
  const resuming = state.cursorInFlight === true;
  if (resuming) {
    state.inflightRestarts += 1;
    if (state.inflightRestarts > MAX_INFLIGHT_RESTARTS) {
      state.state = "BLOCKED";
      state.blockedReason = "interrupted cursor restarts exceeded";
      state.cursorInFlight = false;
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
      state.state = "BLOCKED";
      state.blockedReason = "implementation attempt limit reached";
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

export async function runDeliveryWorker(options, deps) {
  const finish = (exitCode, state, message) => {
    const text = redact(message);
    if (exitCode === 0) deps.log(text);
    else deps.err(text);
    return { exitCode, state, summary: text };
  };

  const preflight = await deps.preflight();
  if (!preflight.ok) {
    return finish(1, "IDLE", ["preflight failed", ...(preflight.lines || [])].join("\n"));
  }

  const snapshot = await deps.git.inspect();
  if (!snapshot.ok) return finish(1, "IDLE", snapshot.message);
  if (snapshot.repo !== EXPECTED_REPO) {
    return finish(1, "IDLE", `repository is ${snapshot.repo}, expected ${EXPECTED_REPO}`);
  }

  const fetched = await deps.git.fetch();
  if (!fetched.ok) return finish(1, "IDLE", fetched.message || "git fetch origin failed");

  const loaded = deps.checkpoint.load();
  if (loaded.corrupt) return finish(1, "BLOCKED", loaded.message || "checkpoint is invalid");

  const tree = assessWorkingTree(snapshot, loaded.value);
  if (!tree.ok) return finish(1, "IDLE", tree.message);

  if (loaded.value?.state === "BLOCKED") {
    return finish(
      1,
      "BLOCKED",
      `checkpoint is BLOCKED for issue #${loaded.value.issueNumber} on ${loaded.value.branch}: ${loaded.value.blockedReason || "blocked"}`,
    );
  }

  if (options.issue && loaded.value && loaded.value.issueNumber !== options.issue) {
    return finish(
      1,
      "BLOCKED",
      `checkpoint is for issue #${loaded.value.issueNumber}; refusing to switch to #${options.issue}`,
    );
  }

  const selected = await selectIssue(options, loaded.value, deps);
  if (!selected.ok) return finish(selected.exitCode, selected.state, selected.message);
  const issue = selected.issue;
  if (!String(issue.title || "").trim()) return finish(1, "IDLE", "issue title is empty");

  const branches = await deps.git.listBranches();
  if (!branches.ok) return finish(1, "BLOCKED", branches.message);
  const plan = planBranch({
    issueNumber: issue.number,
    title: issue.title,
    currentBranch: snapshot.branch,
    localBranches: branches.local,
    remoteBranches: branches.remote,
    checkpointBranch: loaded.value?.branch ?? null,
  });
  if (plan.action === "stop") return finish(1, "BLOCKED", plan.reason);
  if (snapshot.dirty && plan.branch !== snapshot.branch) {
    return finish(1, "IDLE", "working tree is dirty; refusing to switch branches");
  }
  if (plan.action === "create" && !(await deps.git.hasOriginDevelop())) {
    return finish(1, "BLOCKED", "origin/develop is not available");
  }
  const applied = await deps.git.applyBranchPlan(plan);
  if (!applied.ok) return finish(1, "BLOCKED", applied.message);
  if (applied.branch === "develop") return finish(1, "BLOCKED", "refusing to work on develop");

  const resumed =
    loaded.value &&
    loaded.value.issueNumber === issue.number &&
    loaded.value.branch === applied.branch
      ? loaded.value
      : null;

  if (resumed?.state === "LOCAL_READY" && !snapshot.dirty) {
    return finish(0, "LOCAL_READY", readySummary(resumed, issue));
  }

  let state = resumed || freshCheckpoint(issue, applied.branch, options, deps.now());
  if (resumed?.state === "LOCAL_READY" && snapshot.dirty) state.state = "LOCAL_VERIFY";
  if (options.withPersistence) {
    state.withPersistence = true;
    state.persistenceMode = "persistence";
  }
  state.issueTitle = issue.title;
  state.branch = applied.branch;

  const maxSteps = options.maxRemediations + options.maxImplementationAttempts + 8;
  for (let step = 0; step < maxSteps; step += 1) {
    state.timestamps.updatedAt = deps.now();
    if (state.state === "IMPLEMENTING") {
      const cursorResult = await runCursorPhase(state, issue, options, deps);
      if (cursorResult.interrupted) throw cursorResult.error;
      if (cursorResult.blocked) return finish(1, "BLOCKED", blockedSummary(state, issue));
      if (!cursorResult.ok) {
        const scheduled = scheduleRemediation(
          state,
          cursorFailure(cursorResult),
          options.maxRemediations,
        );
        state.timestamps.updatedAt = deps.now();
        deps.checkpoint.save(state);
        if (!scheduled) return finish(1, "BLOCKED", blockedSummary(state, issue));
        continue;
      }
      const changes = await deps.git.hasChangesVsBase();
      if (!changes.ok) return finish(1, "BLOCKED", changes.message);
      if (!changes.changed) {
        const scheduled = scheduleRemediation(
          state,
          {
            command: "agent",
            exitCode: 0,
            timedOut: false,
            summary: "agent exited 0 but produced no changes against origin/develop",
          },
          options.maxRemediations,
        );
        state.timestamps.updatedAt = deps.now();
        deps.checkpoint.save(state);
        if (!scheduled) return finish(1, "BLOCKED", blockedSummary(state, issue));
        continue;
      }
      state.state = "LOCAL_VERIFY";
      state.phase = "implement";
      state.lastFailure = null;
      deps.checkpoint.save(state);
      continue;
    }

    if (state.state === "LOCAL_VERIFY") {
      const paths = await deps.git.changedPaths();
      if (!paths.ok) return finish(1, "BLOCKED", paths.message);
      const mode = resolvePersistenceMode({
        explicit: Boolean(options.withPersistence || state.withPersistence),
        labels: issue.labels,
        changedPaths: paths.paths,
      });
      state.persistenceMode = mode;
      if (mode === "persistence") state.withPersistence = true;
      state.timestamps.verifyStartedAt = deps.now();
      state.timestamps.updatedAt = deps.now();
      deps.checkpoint.save(state);
      const verified = await deps.verify({
        withPersistence: state.persistenceMode === "persistence",
      });
      if (verified.ok) {
        state.state = "LOCAL_READY";
        state.timestamps.readyAt = deps.now();
        state.timestamps.updatedAt = deps.now();
        state.lastFailure = null;
        state.blockedReason = null;
        deps.checkpoint.save(state);
        return finish(0, "LOCAL_READY", readySummary(state, issue));
      }
      const scheduled = scheduleRemediation(
        state,
        {
          command: verified.command,
          exitCode: Number.isInteger(verified.exitCode) ? verified.exitCode : 1,
          timedOut: Boolean(verified.timedOut),
          summary: verified.output || "verification failed",
        },
        options.maxRemediations,
      );
      state.timestamps.updatedAt = deps.now();
      deps.checkpoint.save(state);
      if (!scheduled) return finish(1, "BLOCKED", blockedSummary(state, issue));
      continue;
    }

    return finish(1, "BLOCKED", `unexpected state ${state.state}`);
  }

  state.state = "BLOCKED";
  state.blockedReason = "worker step guard tripped";
  state.timestamps.updatedAt = deps.now();
  deps.checkpoint.save(state);
  return finish(1, "BLOCKED", blockedSummary(state, issue));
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
    const reasons = rejectionReasons(fetchedIssue.issue, { requireBody: true });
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
