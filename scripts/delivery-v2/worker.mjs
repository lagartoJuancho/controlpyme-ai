#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { HELP, parseWorkerArgs } from "./lib/args.mjs";
import { EXPECTED_PROJECT_NUMBER, EXPECTED_REPO } from "./lib/constants.mjs";
import { createFileCheckpoint } from "./lib/checkpoint.mjs";
import { runCursor } from "./lib/cursor.mjs";
import { createGit } from "./lib/git.mjs";
import { createGithub } from "./lib/github.mjs";
import { runPreflight } from "./preflight.mjs";
import { WorkerInterrupted, runDeliveryWorker } from "./lib/run-worker.mjs";
import { runVerify } from "./lib/verify.mjs";
import { redact } from "./lib/redact.mjs";

function printPreflight(result) {
  for (const line of result.lines) {
    if (line.startsWith("MISSING") || line.startsWith("INVALID")) console.error(line);
    else console.log(line);
  }
}

async function main() {
  const parsed = parseWorkerArgs(process.argv.slice(2));
  if (!parsed.ok) {
    console.error(parsed.message);
    process.exit(2);
  }
  if (parsed.options.help) {
    console.log(HELP);
    process.exit(0);
  }

  const cwd = realpathSync(process.cwd());
  const result = await runDeliveryWorker(parsed.options, {
    preflight() {
      const preflight = runPreflight();
      printPreflight(preflight);
      return preflight;
    },
    git: createGit(cwd),
    github: createGithub({
      cwd,
      repo: EXPECTED_REPO,
      projectNumber: EXPECTED_PROJECT_NUMBER,
    }),
    cursor(input) {
      return runCursor({ cwd, prompt: input.prompt, timeoutMs: input.timeoutMs });
    },
    verify(input) {
      return runVerify({ cwd, withPersistence: input.withPersistence });
    },
    checkpoint: createFileCheckpoint(cwd),
    now: () => new Date().toISOString(),
    log: (message) => console.log(message),
    err: (message) => console.error(message),
  });
  process.exit(result.exitCode);
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isDirectRun()) {
  main().catch((error) => {
    if (error instanceof WorkerInterrupted || error?.name === "WorkerInterrupted") {
      console.error("delivery worker interrupted; checkpoint kept for restart");
      process.exit(1);
    }
    console.error(redact(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  });
}
