import { spawn } from "node:child_process";
import { redact, tail } from "./redact.mjs";

export function verifyCommand(withPersistence) {
  return withPersistence ? "pnpm verify:local:persistence" : "pnpm verify:local";
}

export function verifyArgs(withPersistence) {
  const command = verifyCommand(withPersistence);
  return ["pnpm", command.split(" ").slice(1)];
}

export function runVerify({ cwd, withPersistence, spawnImpl = spawn }) {
  const [command, args] = verifyArgs(withPersistence);
  const display = verifyCommand(withPersistence);
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(command, args, {
        cwd,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({
        ok: false,
        exitCode: 1,
        timedOut: false,
        command: display,
        output: tail(redact(error instanceof Error ? error.message : String(error))),
      });
      return;
    }
    let output = "";
    let settled = false;
    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      resolve({
        ok: exitCode === 0,
        exitCode,
        timedOut: false,
        command: display,
        output: tail(redact(output)),
      });
    };
    child.stdout?.on("data", (chunk) => {
      output = tail(`${output}${chunk.toString("utf8")}`, 64_000);
    });
    child.stderr?.on("data", (chunk) => {
      output = tail(`${output}${chunk.toString("utf8")}`, 64_000);
    });
    child.on("error", (error) => {
      output = tail(`${output}\n${error.message}`, 64_000);
      finish(1);
    });
    child.on("exit", (code) => finish(code ?? 1));
  });
}
