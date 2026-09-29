const INFRA_CI_PATTERNS = [
  /billing/i,
  /quota/i,
  /spent.*budget/i,
  /payment.?required/i,
  /permission.?denied/i,
  /not authorized/i,
  /runner.*(unavailable|offline|not found)/i,
  /no available runners/i,
  /GitHub Actions.*(disabled|unavailable)/i,
  /resource not accessible/i,
  /API rate limit/i,
];

export function classifyCiFailureText(text) {
  const value = String(text || "");
  if (INFRA_CI_PATTERNS.some((pattern) => pattern.test(value))) return "infrastructure";
  return "failure";
}

export function summarizeCheckRuns(checkRuns) {
  const runs = Array.isArray(checkRuns) ? checkRuns : [];
  if (runs.length === 0) {
    return { conclusion: "pending", summary: "no check runs observed yet", failed: [] };
  }
  const pending = [];
  const failed = [];
  const infra = [];
  for (const run of runs) {
    const name = String(run.name || run.context || "check");
    const status = String(run.status || "").toLowerCase();
    const conclusion = String(run.conclusion || "").toLowerCase();
    const text = `${name}\n${run.output || ""}\n${conclusion}`;
    if (status !== "completed") {
      pending.push(name);
      continue;
    }
    if (conclusion === "success" || conclusion === "neutral" || conclusion === "skipped") {
      continue;
    }
    if (classifyCiFailureText(text) === "infrastructure") {
      infra.push(name);
    } else {
      failed.push(name);
    }
  }
  if (infra.length > 0) {
    return {
      conclusion: "infrastructure",
      summary: `infrastructure CI failure: ${infra.join(", ")}`,
      failed: infra,
    };
  }
  if (pending.length > 0) {
    return {
      conclusion: "pending",
      summary: `CI pending: ${pending.join(", ")}`,
      failed: [],
    };
  }
  if (failed.length > 0) {
    return {
      conclusion: "failure",
      summary: `CI failure: ${failed.join(", ")}`,
      failed,
    };
  }
  return { conclusion: "success", summary: "CI success for exact SHA", failed: [] };
}

/**
 * Observe GitHub CI for publishedHeadSha only. Never triggers or reruns workflows.
 */
export async function observePublishedCi({ state, deps, options }) {
  const sha = state.publishedHeadSha;
  if (!sha) return { ok: false, block: true, reason: "publishedHeadSha is missing" };
  if (!state.prNumber) return { ok: false, block: true, reason: "PR number is missing" };

  if (state.ci?.rerunAttempted) {
    return { ok: false, block: true, reason: "automatic CI rerun is forbidden" };
  }

  const startedAt = state.timestamps.ciStartedAt || deps.now();
  state.timestamps.ciStartedAt = startedAt;
  const timeoutMs = options.ciTimeoutMs ?? 60 * 60 * 1000;
  const pollIntervalMs = Math.max(30_000, options.pollIntervalMs ?? 30_000);
  const deadline = Date.parse(startedAt) + timeoutMs;

  while (true) {
    const observed = await deps.github.getPullRequestChecks({
      prNumber: state.prNumber,
      headSha: sha,
    });
    if (!observed.ok) {
      return { ok: false, block: true, reason: observed.message || "could not observe CI" };
    }
    if (observed.headSha && observed.headSha !== sha) {
      return {
        ok: false,
        block: true,
        reason: `PR head ${observed.headSha} does not match publishedHeadSha ${sha}`,
      };
    }

    const summary = summarizeCheckRuns(observed.checkRuns);
    state.ci = {
      sha,
      conclusion: summary.conclusion,
      summary: summary.summary,
      failed: summary.failed,
      observedAt: deps.now(),
      rerunAttempted: false,
    };

    if (summary.conclusion === "success") {
      return { ok: true, conclusion: "success", summary: summary.summary };
    }
    if (summary.conclusion === "infrastructure") {
      return { ok: false, block: true, reason: summary.summary, conclusion: "infrastructure" };
    }
    if (summary.conclusion === "failure") {
      return {
        ok: true,
        conclusion: "failure",
        summary: summary.summary,
        failed: summary.failed,
      };
    }

    const nowMs = Date.parse(deps.now());
    if (!Number.isFinite(nowMs) || nowMs > deadline) {
      return {
        ok: false,
        block: true,
        reason: `CI wait timed out after ${timeoutMs}ms for ${sha}`,
        conclusion: "pending",
      };
    }

    await deps.sleep(pollIntervalMs);
  }
}

export function assertNoWorkflowRun(args) {
  const list = Array.isArray(args) ? args.map(String) : [];
  if (list.includes("workflow") && list.includes("run")) {
    throw new Error("refusing gh workflow run");
  }
  if (list.some((arg) => arg === "workflow_dispatch")) {
    throw new Error("refusing workflow_dispatch");
  }
  return list;
}
