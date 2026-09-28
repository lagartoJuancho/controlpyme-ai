#!/usr/bin/env node
/**
 * Supervised Cursor execution loop
 *
 * Executes real cursor-agent CLI using CURSOR_API_KEY with bounded invocations.
 * Evaluates canonical state after each invocation and chains via DELIVERY_GITHUB_TOKEN.
 *
 * Reference: event-crm-operations run-supervised-cursor-loop pattern
 */

import { execSync, spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const MAX_INVOCATIONS_PER_JOB = parseInt(process.env.MAX_CURSOR_INVOCATIONS || "2", 10);
const CURSOR_TIMEOUT_MS = parseInt(process.env.CURSOR_TIMEOUT_MS || "1800000", 10); // 30 min default

async function main() {
  console.log("=== Supervised Cursor Loop ===");

  // Runtime verification of required secrets
  if (!process.env.CURSOR_API_KEY) {
    console.error("MANUAL_INTERVENTION_REQUIRED: CURSOR_API_KEY not configured");
    console.log(
      JSON.stringify({
        status: "MANUAL_INTERVENTION_REQUIRED",
        reason: "Missing CURSOR_API_KEY secret",
        required: "Configure CURSOR_API_KEY in GitHub repository secrets",
      }),
    );
    process.exit(1);
  }

  if (!process.env.DELIVERY_GITHUB_TOKEN) {
    console.error("MANUAL_INTERVENTION_REQUIRED: DELIVERY_GITHUB_TOKEN not configured");
    console.log(
      JSON.stringify({
        status: "MANUAL_INTERVENTION_REQUIRED",
        reason: "Missing DELIVERY_GITHUB_TOKEN secret",
        required:
          "Configure DELIVERY_GITHUB_TOKEN in GitHub repository secrets for workflow chaining",
      }),
    );
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const mode = args[0] || "implement"; // implement | remediate | continue
  const target = args[1]; // issue number or PR number

  console.log(`Mode: ${mode}, Target: ${target}`);

  const invocationCount = getCurrentInvocationCount();
  console.log(`Invocation count: ${invocationCount}/${MAX_INVOCATIONS_PER_JOB}`);

  if (invocationCount >= MAX_INVOCATIONS_PER_JOB) {
    console.log("Invocation limit reached - will chain to next workflow run");
    return {
      status: "DELIVERY_CONTINUING",
      invocationCount,
      message: "Bounded invocation limit reached, workflow will chain continuation",
    };
  }

  incrementInvocationCount();

  const prompt = buildPrompt(mode, target);
  const result = await runCursorAgent(prompt, mode, target);

  console.log("Cursor agent execution completed");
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

  prompt = prompt.replace(/\{TARGET\}/g, target || "N/A");
  prompt = prompt.replace(/\{REPO\}/g, getRepoFullName());
  prompt = prompt.replace(/\{BRANCH\}/g, getCurrentBranch());

  return prompt;
}

async function runCursorAgent(prompt, mode, target) {
  console.log("Invoking real cursor-agent CLI...");
  console.log("Prompt length:", prompt.length, "chars");

  const promptFile = resolve(process.cwd(), ".github/.cursor-prompt.txt");
  writeFileSync(promptFile, prompt, "utf8");

  try {
    const agentArgs = buildCursorAgentArgs(mode, target, promptFile);
    console.log("Executing:", "cursor-agent", agentArgs.join(" "));

    const result = spawn("cursor-agent", agentArgs, {
      encoding: "utf8",
      stdio: "inherit",
      env: {
        ...process.env,
        CURSOR_API_KEY: process.env.CURSOR_API_KEY,
      },
      timeout: CURSOR_TIMEOUT_MS,
    });

    const exitCode = await new Promise((resolve, reject) => {
      result.on("exit", (code, signal) => {
        if (signal) {
          reject(new Error(`Process killed with signal ${signal}`));
        } else {
          resolve(code);
        }
      });
      result.on("error", reject);
    });

    if (exitCode !== 0) {
      throw new Error(`cursor-agent exited with code ${exitCode}`);
    }

    console.log("✓ Cursor agent invocation completed successfully");

    return {
      status: "DELIVERY_CONTINUING",
      message: "Cursor agent execution completed, canonical state evaluation required",
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error("Cursor agent invocation failed:", error.message);

    if (error.message.includes("SIGTERM")) {
      return {
        status: "TIMEOUT",
        message: `Cursor agent timed out after ${CURSOR_TIMEOUT_MS}ms`,
        timestamp: new Date().toISOString(),
      };
    }

    return {
      status: "FAILED",
      message: `Cursor agent failed: ${error.message}`,
      timestamp: new Date().toISOString(),
    };
  }
}

function buildCursorAgentArgs(mode, target, promptFile) {
  const repo = getRepoFullName();
  const branch = getCurrentBranch();

  if (!["implement", "remediate", "continue"].includes(mode)) {
    throw new Error(`Invalid mode: ${mode}`);
  }

  if (target && !/^\d+$/.test(target)) {
    throw new Error(`Invalid target: ${target} (must be numeric)`);
  }

  if (!promptFile.startsWith("/") || promptFile.includes("..")) {
    throw new Error(`Invalid prompt file path: ${promptFile}`);
  }

  const baseArgs = ["run", `--repo=${repo}`, `--branch=${branch}`, `--prompt-file=${promptFile}`];

  if (mode === "implement" && target) {
    baseArgs.push(`--issue=${parseInt(target)}`);
  } else if (mode === "remediate" && target) {
    baseArgs.push(`--pr=${parseInt(target)}`);
  }

  return baseArgs;
}

function getRepoFullName() {
  try {
    const result = spawnSync(
      "gh",
      ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"],
      {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      },
    );

    if (result.status === 0 && result.stdout) {
      const repoName = result.stdout.trim();
      if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repoName)) {
        return repoName;
      }
    }
  } catch (error) {
    console.error("Warning: Could not get repo from gh CLI, falling back");
  }
  return "lagartoJuancho/controlpyme-ai";
}

function getCurrentBranch() {
  try {
    const branch = execSync("git branch --show-current", { encoding: "utf8" }).trim();
    if (branch && /^[a-zA-Z0-9/_.-]+$/.test(branch)) {
      return branch;
    }
  } catch (error) {
    console.error("Warning: Could not get current branch, falling back");
  }
  return "develop";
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
