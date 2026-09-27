#!/usr/bin/env node
/**
 * Supervised Cursor execution loop
 *
 * Runs Cursor Cloud Agent against the current repository state with supervision.
 * Bounded invocations per job to prevent runaway execution.
 */

import { execSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const MAX_INVOCATIONS_PER_JOB = parseInt(process.env.MAX_CURSOR_INVOCATIONS || "2", 10);
const CURSOR_TIMEOUT_MS = parseInt(process.env.CURSOR_TIMEOUT_MS || "1800000", 10); // 30 min default

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] || "implement"; // implement | remediate | continue
  const target = args[1]; // issue number or PR number

  console.log(`Starting supervised Cursor loop: mode=${mode}, target=${target}`);

  const invocationCount = getCurrentInvocationCount();

  if (invocationCount >= MAX_INVOCATIONS_PER_JOB) {
    console.log(`Invocation limit reached (${invocationCount}/${MAX_INVOCATIONS_PER_JOB})`);
    console.log("Will chain to next workflow run for continuation");
    return { status: "LIMIT_REACHED", invocationCount };
  }

  incrementInvocationCount();

  const prompt = buildPrompt(mode, target);
  const result = await runCursor(prompt);

  console.log("Cursor execution completed");
  return result;
}

function getCurrentInvocationCount() {
  const stateFile = resolve(process.cwd(), ".github/.cursor-invocation-count");
  if (existsSync(stateFile)) {
    const count = parseInt(readFileSync(stateFile, "utf8").trim(), 10);
    return isNaN(count) ? 0 : count;
  }
  return 0;
}

function incrementInvocationCount() {
  const stateFile = resolve(process.cwd(), ".github/.cursor-invocation-count");
  const current = getCurrentInvocationCount();
  writeFileSync(stateFile, String(current + 1), "utf8");
}

function buildPrompt(mode, target) {
  const promptsDir = resolve(process.cwd(), "scripts/delivery/prompts");
  let promptFile;

  switch (mode) {
    case "implement":
      promptFile = resolve(promptsDir, "implement-issue.md");
      break;
    case "remediate":
      promptFile = resolve(promptsDir, "remediate-pr.md");
      break;
    case "continue":
      promptFile = resolve(promptsDir, "continue-next.md");
      break;
    default:
      throw new Error(`Unknown mode: ${mode}`);
  }

  if (!existsSync(promptFile)) {
    throw new Error(`Prompt file not found: ${promptFile}`);
  }

  let prompt = readFileSync(promptFile, "utf8");

  // Replace placeholders
  prompt = prompt.replace(/\{TARGET\}/g, target || "N/A");
  prompt = prompt.replace(/\{REPO\}/g, getRepoFullName());
  prompt = prompt.replace(/\{BRANCH\}/g, getCurrentBranch());

  return prompt;
}

async function runCursor(prompt) {
  console.log("Invoking Cursor Cloud Agent...");
  console.log("Prompt length:", prompt.length, "chars");

  // Write prompt file for Cursor agent reference
  const promptFile = resolve(process.cwd(), ".github/.cursor-prompt.txt");
  writeFileSync(promptFile, prompt, "utf8");
  console.log("Cursor prompt written to:", promptFile);

  // Signal Cursor Cloud Agent via GitHub issue comment
  // The Cursor GitHub App monitors for these signals and dispatches agents accordingly
  try {
    const mode = process.argv[0] || "implement";
    const target = process.argv[1] || "";
    const repoFullName = getRepoFullName();

    // Create GitHub issue comment with prompt for Cursor to pick up
    const comment = `@cursor ${mode} ${target}\n\n${prompt}`;

    if (target && target.match(/^\d+$/)) {
      // Post to issue or PR
      execSync(
        `gh issue comment ${target} --body "${escapeForShell(comment)}" --repo ${repoFullName}`,
        { encoding: "utf8", stdio: "inherit" },
      );

      console.log(`Posted Cursor agent signal to #${target}`);

      return {
        status: "SUCCESS",
        message: `Cursor Cloud Agent signaled via comment on #${target}`,
        timestamp: new Date().toISOString(),
      };
    } else {
      console.warn("No valid target for Cursor invocation");
      return {
        status: "SKIPPED",
        message: "No valid issue/PR target provided",
        timestamp: new Date().toISOString(),
      };
    }
  } catch (error) {
    console.error("Failed to signal Cursor:", error.message);
    throw error;
  }
}

function escapeForShell(text) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$")
    .replace(/`/g, "\\`")
    .replace(/\n/g, "\\n");
}

function getRepoFullName() {
  try {
    const remote = execSync("git remote get-url origin", { encoding: "utf8" }).trim();
    const match = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
    return match ? match[1] : "lagartoJuancho/controlpyme-ai";
  } catch {
    return "lagartoJuancho/controlpyme-ai";
  }
}

function getCurrentBranch() {
  try {
    return execSync("git branch --show-current", { encoding: "utf8" }).trim();
  } catch {
    return "develop";
  }
}

main()
  .then((result) => {
    console.log("Result:", JSON.stringify(result, null, 2));
    process.exit(0);
  })
  .catch((error) => {
    console.error("Supervised loop failed:", error);
    process.exit(1);
  });
