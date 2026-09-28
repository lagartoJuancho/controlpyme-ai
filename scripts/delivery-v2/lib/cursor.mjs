import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { PROMPT_FILE } from "./constants.mjs";
import { redact, tail } from "./redact.mjs";

export const CURSOR_EXECUTABLE = "agent";

export function buildCursorArgs(workspace, prompt) {
  if (typeof workspace !== "string" || !workspace.startsWith("/")) {
    throw new Error("cursor workspace must be an absolute path");
  }
  if (workspace.includes("..") || workspace.includes("\n")) {
    throw new Error("cursor workspace must be the validated worker cwd");
  }
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("cursor prompt is empty");
  if (prompt.startsWith("-")) throw new Error("cursor prompt must not look like a flag");
  // `agent --help`: "--trust  Trust the current workspace without prompting".
  // The trusted path is only the cwd the worker already validated.
  return ["-p", "--output-format", "text", "--trust", "--workspace", workspace, prompt];
}

export function runCursor({ cwd, prompt, timeoutMs, spawnImpl = spawn, now = Date.now }) {
  const args = buildCursorArgs(cwd, prompt);
  const promptPath = join(cwd, PROMPT_FILE);
  mkdirSync(dirname(promptPath), { recursive: true, mode: 0o700 });
  writeFileSync(promptPath, prompt, { encoding: "utf8", mode: 0o600 });

  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(CURSOR_EXECUTABLE, args, {
        cwd,
        env: process.env,
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({
        exitCode: 1,
        timedOut: false,
        durationMs: 0,
        stdout: "",
        stderr: tail(redact(error instanceof Error ? error.message : String(error))),
      });
      return;
    }

    const started = now();
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        durationMs: Math.max(0, now() - started),
        stdout: tail(redact(stdout)),
        stderr: tail(redact(stderr)),
      });
    };
    const kill = (signal) => {
      if (child.pid) {
        try {
          process.kill(-child.pid, signal);
          return;
        } catch {
          // The process may not be a group leader in tests.
        }
      }
      if (typeof child.kill === "function") child.kill(signal);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill("SIGTERM");
      finish({ exitCode: 1, timedOut: true });
    }, timeoutMs);

    child.stdout?.on("data", (chunk) => {
      stdout = tail(`${stdout}${chunk.toString("utf8")}`, 64_000);
    });
    child.stderr?.on("data", (chunk) => {
      stderr = tail(`${stderr}${chunk.toString("utf8")}`, 64_000);
    });
    child.on("error", (error) => {
      stderr = tail(`${stderr}\n${error.message}`, 64_000);
      finish({ exitCode: 1, timedOut: false });
    });
    child.on("exit", (code, signal) => {
      finish({
        exitCode: code ?? 1,
        timedOut: timedOut || signal === "SIGTERM" || signal === "SIGKILL",
      });
    });
  });
}
