/**
 * Reviewer trust-boundary helpers.
 * Trusted orchestration code must come from develop (or another immutable trusted ref).
 * PR HEAD is data/worktree only — never execute its package scripts while CURSOR_API_KEY is set.
 */

export const TRUSTED_ORCHESTRATOR_REF = "develop";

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
