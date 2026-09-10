/**
 * Preflight + dependency / serialization gating for agent-implement.
 */

import { assertAutomationEnabled, assertCursorApiKeyPresent } from "./safety.mjs";
import { getIssuePlan, shareSerializationGroup } from "./manifest.mjs";

/**
 * @typedef {{
 *   number: number,
 *   state: string,
 *   title?: string,
 * }} IssueSnapshot
 *
 * @typedef {{
 *   number: number,
 *   state: string,
 *   draft?: boolean,
 *   headRefName?: string,
 *   labels?: string[],
 *   issueNumbers?: number[],
 * }} PullSnapshot
 */

/**
 * @param {{
 *   manifest: import('./manifest.mjs').OrchestrationManifest,
 *   env: NodeJS.ProcessEnv | Record<string, string | undefined>,
 *   issue: IssueSnapshot,
 *   mode: 'implement' | 'remediate',
 *   openPulls: PullSnapshot[],
 *   closedDependencyIssues: IssueSnapshot[],
 *   baseBranch?: string,
 * }} input
 */
export function evaluateImplementPreflight(input) {
  const {
    manifest,
    env,
    issue,
    mode,
    openPulls,
    closedDependencyIssues,
    baseBranch = manifest.base_branch,
  } = input;

  assertAutomationEnabled(env, manifest.kill_switch_variable);
  const secret = assertCursorApiKeyPresent(env, manifest.cursor_api_key_secret);

  if (issue.state !== "OPEN") {
    return fail(`ISSUE_NOT_OPEN: #${issue.number} state=${issue.state}`);
  }
  if (mode !== "implement" && mode !== "remediate") {
    return fail(`INVALID_MODE: ${String(mode)}`);
  }

  const plan = getIssuePlan(manifest, issue.number);
  const closedDeps = new Set(closedDependencyIssues.map((item) => item.number));
  for (const dep of plan.depends_on) {
    if (!closedDeps.has(dep)) {
      return fail(`DEPENDENCY_OPEN: #${issue.number} blocked by #${dep}`);
    }
  }

  const managedOpen = openPulls.filter(
    (pr) =>
      pr.state === "OPEN" &&
      (pr.labels ?? []).includes(manifest.managed_label) &&
      (pr.headRefName ?? "").startsWith(manifest.agent_branch_prefix),
  );

  if (mode === "implement") {
    const sameIssue = managedOpen.find((pr) => (pr.issueNumbers ?? []).includes(issue.number));
    if (sameIssue) {
      return fail(`ACTIVE_PR_EXISTS: #${issue.number} already has PR #${sameIssue.number}`);
    }
  }

  if (plan.serialization_group) {
    const conflict = managedOpen.find((pr) => {
      const others = pr.issueNumbers ?? [];
      return others.some(
        (other) => other !== issue.number && shareSerializationGroup(manifest, issue.number, other),
      );
    });
    if (conflict) {
      return fail(
        `SERIALIZATION_BUSY: group=${plan.serialization_group} held by PR #${conflict.number}`,
      );
    }
  }

  return {
    ok: true,
    reason: "PREFLIGHT_OK",
    cursorApiKeyPresent: secret.cursorApiKeyPresent,
    baseBranch,
    branchName: `${manifest.agent_branch_prefix}${issue.number}-${slugify(issue.title ?? "work")}`,
    serializationGroup: plan.serialization_group ?? null,
  };
}

/**
 * @param {string} reason
 */
function fail(reason) {
  return { ok: false, reason, cursorApiKeyPresent: false };
}

/**
 * @param {string} title
 */
export function slugify(title) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug.length > 0 ? slug : "work";
}
