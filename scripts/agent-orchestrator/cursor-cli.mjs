/**
 * Build pinned Cursor Agent CLI install + invocation commands.
 * Verified against https://cursor.com/docs/cli/headless and cursor.com/install (2026-09-10).
 */

/**
 * @param {{ version: string, linux_x64_url: string, binary_name: string }} cursorCli
 * @param {{ os?: string, arch?: string }} [platform]
 */
export function resolveCursorCliDownloadUrl(cursorCli, platform = {}) {
  const os = platform.os ?? "linux";
  const arch = platform.arch ?? "x64";
  if (os === "linux" && arch === "x64") return cursorCli.linux_x64_url;
  return `https://downloads.cursor.com/lab/${cursorCli.version}/${os}/${arch}/agent-cli-package.tar.gz`;
}

/**
 * @param {{ version: string, linux_x64_url: string, binary_name: string }} cursorCli
 * @param {string} installDir
 */
export function buildCursorCliInstallPlan(cursorCli, installDir) {
  if (!cursorCli.version || cursorCli.version === "latest") {
    throw new Error("Refusing mutable cursor CLI version");
  }
  const url = resolveCursorCliDownloadUrl(cursorCli);
  const tarball = `${installDir}/agent-cli-package.tar.gz`;
  const extractDir = `${installDir}/dist`;
  return {
    version: cursorCli.version,
    url,
    tarball,
    extractDir,
    binaryPath: `${extractDir}/dist-package/${cursorCli.binary_name}`,
    commands: [
      ["mkdir", ["-p", installDir, extractDir]],
      ["curl", ["-fsSL", url, "-o", tarball]],
      ["tar", ["-xzf", tarball, "-C", extractDir]],
    ],
  };
}

/**
 * @param {{
 *   binaryPath: string,
 *   mode: 'implement' | 'remediate' | 'review',
 *   prompt: string,
 *   workspace: string,
 *   implementArgs: string[],
 *   reviewArgs: string[],
 * }} input
 */
export function buildCursorCliInvocation(input) {
  const args =
    input.mode === "review"
      ? [...input.reviewArgs, "--workspace", input.workspace, input.prompt]
      : [...input.implementArgs, "--workspace", input.workspace, input.prompt];

  if (input.mode === "review" && args.includes("--force")) {
    throw new Error("Review invocation must not include --force");
  }

  return {
    command: input.binaryPath,
    args,
    // Caller must supply CURSOR_API_KEY in env; never log it.
    requiredEnvPresent: ["CURSOR_API_KEY"],
  };
}

/**
 * @param {typeof import('node:child_process').spawnSync} spawnSync
 * @param {{ command: string, args: string[], env: NodeJS.ProcessEnv, cwd?: string }} invocation
 */
export function runCursorCli(spawnSync, invocation) {
  if (!invocation.env.CURSOR_API_KEY) {
    throw new Error("CURSOR_API_KEY missing (existence=false)");
  }
  const result = spawnSync(invocation.command, invocation.args, {
    cwd: invocation.cwd,
    env: invocation.env,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    status: result.status,
    // Do not return env; stdout/stderr may be persisted — callers must redact.
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

/**
 * After a review session, working tree must remain clean (reviewer must not edit).
 * @param {string} gitStatusPorcelain
 */
export function assertReviewDidNotMutateWorktree(gitStatusPorcelain) {
  if (gitStatusPorcelain.trim() !== "") {
    throw new Error("REVIEW_MUTATION_FORBIDDEN: independent review modified the worktree");
  }
}
