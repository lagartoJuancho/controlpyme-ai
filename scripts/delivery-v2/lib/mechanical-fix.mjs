/**
 * Detect trivial prettier/format failures that can be fixed without a long agent session.
 * Never treat semantic assertion / type / test failures as mechanical.
 */
export function isMechanicalVerifyFailure(failure) {
  const text = String(failure?.summary || failure?.output || "");
  const command = String(failure?.command || "");
  if (
    /assertion failed|FAIL\s|Type error|TS\d{4}|Cannot find|not assignable|expected .* to/i.test(
      text,
    )
  ) {
    return false;
  }
  if (/prettier|--check|Code style issues|format.*check/i.test(text)) return true;
  if (
    command.includes("verify:local") &&
    /prettier/i.test(text) &&
    !/eslint|vitest|typecheck/i.test(text)
  ) {
    return true;
  }
  return false;
}

export async function tryMechanicalFix({ failure, deps }) {
  if (!isMechanicalVerifyFailure(failure)) {
    return { ok: false, attempted: false };
  }
  if (typeof deps.mechanicalFix !== "function") {
    return { ok: false, attempted: false };
  }
  const result = await deps.mechanicalFix({ failure });
  return {
    ok: Boolean(result?.ok),
    attempted: true,
    output: result?.output || "",
    command: result?.command || "pnpm format:write",
  };
}
