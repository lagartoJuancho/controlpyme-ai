/**
 * Reviewer trust-boundary helpers.
 * Trusted orchestration code must come from develop (or another immutable trusted ref).
 * PR HEAD is data/worktree only — never execute its package scripts while CURSOR_API_KEY is set.
 *
 * Credential boundary: "no GH_TOKEN to Cursor" also means no persisted git credentials
 * from actions/checkout (persist-credentials: false) and no GITHUB_TOKEN/GH_TOKEN in
 * the Cursor process environment.
 */

export const TRUSTED_ORCHESTRATOR_REF = "develop";

export const AGENT_WORKFLOW_FILES = Object.freeze([
  ".github/workflows/agent-implement.yml",
  ".github/workflows/agent-review.yml",
  ".github/workflows/agent-merge.yml",
  ".github/workflows/agent-continue.yml",
]);

/**
 * @param {{
 *   trustedCheckoutPath: string,
 *   prHeadCheckoutPath: string,
 *   commandCwd: string,
 *   env: Record<string, string | undefined>,
 * }} input
 */
export function assertReviewerTrustBoundary(input) {
  const { trustedCheckoutPath, prHeadCheckoutPath, commandCwd, env } = input;
  if (!trustedCheckoutPath || !prHeadCheckoutPath) {
    throw new Error("TRUST_BOUNDARY: trusted and PR checkout paths are required");
  }
  if (trustedCheckoutPath === prHeadCheckoutPath) {
    throw new Error("TRUST_BOUNDARY: trusted checkout must be distinct from PR HEAD checkout");
  }
  if (commandCwd !== trustedCheckoutPath) {
    throw new Error(
      `TRUST_BOUNDARY: orchestrator commands must run from trusted checkout (${trustedCheckoutPath}), not ${commandCwd}`,
    );
  }
  const keyPresent = Boolean(env.CURSOR_API_KEY && env.CURSOR_API_KEY.length > 0);
  return {
    ok: true,
    trustedRef: TRUSTED_ORCHESTRATOR_REF,
    cursorApiKeyPresent: keyPresent,
    prHeadIsDataOnly: true,
  };
}

/**
 * A secret-bearing Cursor reviewer may trust only the trusted orchestrator checkout.
 * The PR HEAD checkout remains inert review data and must never be the Cursor workspace.
 * @param {{
 *   trustedCheckoutPath: string,
 *   prHeadCheckoutPath: string,
 *   reviewerWorkspacePath: string,
 *   env: Record<string, string | undefined>,
 * }} input
 */
export function assertTrustedReviewerWorkspace(input) {
  const { trustedCheckoutPath, prHeadCheckoutPath, reviewerWorkspacePath, env } = input;
  if (!env.CURSOR_API_KEY) {
    throw new Error("CURSOR_API_KEY missing (existence=false)");
  }
  if (!trustedCheckoutPath || !prHeadCheckoutPath || !reviewerWorkspacePath) {
    throw new Error("TRUST_BOUNDARY: reviewer workspace paths are required");
  }
  if (trustedCheckoutPath === prHeadCheckoutPath) {
    throw new Error("TRUST_BOUNDARY: trusted checkout must be distinct from PR HEAD checkout");
  }
  if (reviewerWorkspacePath !== trustedCheckoutPath) {
    throw new Error(
      `TRUST_BOUNDARY: secret-bearing Cursor reviewer workspace must be trusted checkout (${trustedCheckoutPath}), not ${reviewerWorkspacePath}`,
    );
  }
  if (reviewerWorkspacePath === prHeadCheckoutPath) {
    throw new Error(
      "TRUST_BOUNDARY: PR HEAD must remain data-only and cannot be a trusted reviewer workspace",
    );
  }
  return {
    ok: true,
    trustedRef: TRUSTED_ORCHESTRATOR_REF,
    reviewerWorkspaceIsTrusted: true,
    prHeadIsDataOnly: true,
  };
}

/**
 * Env for running PR-HEAD-controlled scripts (install/lifecycle). Must never include the secret.
 * @param {Record<string, string | undefined>} env
 */
export function envForUntrustedPrScripts(env) {
  const next = { ...env };
  delete next.CURSOR_API_KEY;
  return next;
}

/**
 * Env allowed for the trusted Cursor reviewer binary only.
 * @param {Record<string, string | undefined>} env
 */
export function envForTrustedReviewerProcess(env) {
  if (!env.CURSOR_API_KEY) {
    throw new Error("CURSOR_API_KEY missing (existence=false)");
  }
  return env;
}

/**
 * @param {string[]} commands — shell command lines that would run under a given cwd/env
 * @param {{ cwd: string, prHeadCheckoutPath: string, env: Record<string, string | undefined> }} ctx
 */
export function assertNoUntrustedExecutionWithSecret(commands, ctx) {
  const keyPresent = Boolean(ctx.env.CURSOR_API_KEY && ctx.env.CURSOR_API_KEY.length > 0);
  if (!keyPresent) return { ok: true };
  const dangerous = /(?:^|\s)(?:pnpm|npm|yarn|node|tsx|vite|turbo)\b/i;
  for (const cmd of commands) {
    if (ctx.cwd === ctx.prHeadCheckoutPath && dangerous.test(cmd)) {
      throw new Error(
        `TRUST_BOUNDARY: refusing to run PR-HEAD-controlled command while CURSOR_API_KEY is present: ${cmd}`,
      );
    }
    if (
      ctx.cwd === ctx.prHeadCheckoutPath &&
      /package\.json|scripts\/|node_modules\/\.bin/i.test(cmd)
    ) {
      throw new Error(
        `TRUST_BOUNDARY: refusing PR-HEAD script path while CURSOR_API_KEY is present: ${cmd}`,
      );
    }
  }
  return { ok: true };
}

/**
 * Extract `actions/checkout` `with:` blocks from a workflow YAML string.
 * Stops at the next list item step so credentials from a later checkout cannot
 * satisfy an earlier one.
 * @param {string} workflowYaml
 * @returns {Array<{ withBlock: string, index: number }>}
 */
export function listCheckoutWithBlocks(workflowYaml) {
  const lines = String(workflowYaml ?? "").split("\n");
  /** @type {Array<{ withBlock: string, index: number }>} */
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/uses:\s*actions\/checkout@/.test(lines[i] ?? "")) continue;
    /** @type {string[]} */
    const collected = [];
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j] ?? "";
      if (/^\s*-\s/.test(line)) break;
      collected.push(line);
    }
    blocks.push({ withBlock: collected.join("\n"), index: i });
  }
  return blocks;
}

/**
 * Fail if any actions/checkout lacks persist-credentials: false.
 * @param {string} workflowYaml
 * @param {string} [label]
 */
export function assertCheckoutsDisablePersistedCredentials(workflowYaml, label = "workflow") {
  const blocks = listCheckoutWithBlocks(workflowYaml);
  if (blocks.length === 0) {
    throw new Error(`TRUST_BOUNDARY: ${label} has no actions/checkout steps`);
  }
  for (const [i, block] of blocks.entries()) {
    if (!/persist-credentials:\s*false\b/.test(block.withBlock)) {
      throw new Error(
        `TRUST_BOUNDARY: ${label} checkout #${i + 1} must set persist-credentials: false (no GITHUB_TOKEN in .git/config before Cursor)`,
      );
    }
  }
  return { ok: true, checkoutCount: blocks.length };
}

/**
 * Implementer write auth must appear only after the Cursor process step.
 * @param {string} implementYaml
 */
export function assertImplementWriteAuthAfterCursor(implementYaml) {
  const text = String(implementYaml ?? "");
  const cursorIdx = text.indexOf("Run Cursor Agent CLI");
  const pushIdx = text.indexOf("Commit, push, upsert managed PR");
  if (cursorIdx < 0 || pushIdx < 0) {
    throw new Error("TRUST_BOUNDARY: implement workflow missing Cursor or push step");
  }
  if (!(cursorIdx < pushIdx)) {
    throw new Error("TRUST_BOUNDARY: Cursor step must precede commit/push write auth");
  }

  const cursorStep = text.slice(cursorIdx, pushIdx);
  const pushStep = text.slice(pushIdx);
  if (/gh auth setup-git/.test(cursorStep)) {
    throw new Error("TRUST_BOUNDARY: git write auth must not run in the Cursor step");
  }
  if (!/gh auth setup-git/.test(pushStep)) {
    throw new Error(
      "TRUST_BOUNDARY: commit/push step must re-authenticate git (gh auth setup-git) after Cursor",
    );
  }
  if (!/GITHUB_TOKEN:\s*""/.test(cursorStep) && !/unset GITHUB_TOKEN/.test(cursorStep)) {
    throw new Error("TRUST_BOUNDARY: Cursor step must clear GITHUB_TOKEN for the agent process");
  }
  return { ok: true };
}
