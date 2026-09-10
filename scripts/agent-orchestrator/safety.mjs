/**
 * Kill switch + secret presence helpers.
 * Secret values must never be returned, logged, or interpolated.
 */

/**
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} env
 * @param {string} [variableName]
 */
export function isAutomationEnabled(env, variableName = "CPY_AGENT_AUTOMATION_ENABLED") {
  return env[variableName] === "true";
}

/**
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} env
 * @param {string} [variableName]
 */
export function assertAutomationEnabled(env, variableName = "CPY_AGENT_AUTOMATION_ENABLED") {
  if (!isAutomationEnabled(env, variableName)) {
    throw new Error(
      `AUTOMATION_DISABLED: ${variableName} must be the literal string "true" (fail-closed)`,
    );
  }
}

/**
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} env
 * @param {string} [secretName]
 * @returns {{ cursorApiKeyPresent: boolean }}
 */
export function assertCursorApiKeyPresent(env, secretName = "CURSOR_API_KEY") {
  const raw = env[secretName];
  const present = typeof raw === "string" && raw.length > 0;
  if (!present) {
    throw new Error(`${secretName} missing (existence=false); refusing to continue`);
  }
  return { cursorApiKeyPresent: true };
}

/**
 * Redacts any accidental secret-looking env interpolation from text.
 * @param {string} text
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} env
 */
export function redactSecrets(text, env) {
  let out = text;
  const key = env.CURSOR_API_KEY;
  if (typeof key === "string" && key.length > 0) {
    out = out.split(key).join("[REDACTED_CURSOR_API_KEY]");
  }
  return out;
}
