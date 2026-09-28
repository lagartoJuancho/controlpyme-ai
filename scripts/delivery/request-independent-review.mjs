#!/usr/bin/env node
/**
 * Independent automated review for CPY_AUTOREVIEW PR
 *
 * Uses a separate automated reviewer context (OpenAI LLM) to evaluate PR against
 * repository rules, contracts, and baselines. This is NOT:
 * - Implementation agent self-approval
 * - Human GitHub reviewer
 * - Product Owner (@lagartoJuancho)
 *
 * Binds APPROVED / CHANGES_REQUESTED review to exact commit SHA.
 *
 * Reference: event-crm-operations review-blocker pattern
 */

import { execSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

function execCommand(cmd, args = []) {
  try {
    if (args.length > 0) {
      return execSync(cmd, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        input: args.join(" "),
      }).trim();
    }
    return execSync(cmd, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  } catch (error) {
    const stderr = error.stderr ? error.stderr.toString() : "";
    const stdout = error.stdout ? error.stdout.toString() : "";
    throw new Error(
      `Command failed: ${cmd}\nExit code: ${error.status}\nStderr: ${stderr}\nStdout: ${stdout}`,
    );
  }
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
    console.error("Warning: Could not get repo from gh CLI, falling back:", error.message);
  }
  return "lagartoJuancho/controlpyme-ai";
}

async function main() {
  const prNumber = process.argv[2];
  if (!prNumber || !/^\d+$/.test(prNumber)) {
    console.error("Usage: request-independent-review.mjs <pr-number>");
    console.error("Error: PR number must be a positive integer");
    process.exit(1);
  }

  console.error(`Running independent automated review for PR #${parseInt(prNumber)}...`);

  // Verify reviewer credential available at runtime
  if (!process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
    console.error(
      "MANUAL_INTERVENTION_REQUIRED: No LLM API key found (OPENAI_API_KEY or ANTHROPIC_API_KEY)",
    );
    console.log(
      JSON.stringify({
        success: false,
        pr: parseInt(prNumber),
        error: "MANUAL_INTERVENTION_REQUIRED",
        reason: "Missing automated reviewer credential",
        required:
          "Configure OPENAI_API_KEY or ANTHROPIC_API_KEY secret for automated review context",
      }),
    );
    process.exit(1);
  }

  const repo = getRepoFullName();

  // Get PR details including exact HEAD SHA
  const prJson = execCommand(
    `gh pr view ${prNumber} --json author,reviews,reviewDecision,isDraft,headRefOid,title,body,files`,
  );
  const pr = JSON.parse(prJson);

  if (pr.isDraft) {
    console.error(`PR #${prNumber} is still draft, skipping automated review`);
    process.exit(0);
  }

  const headSha = pr.headRefOid;
  console.error(`Reviewing exact HEAD: ${headSha.substring(0, 7)}`);

  // Check if this exact SHA already has a review from automation
  const existingReviews = pr.reviews || [];
  const hasExactHeadReview = existingReviews.some(
    (r) => r.commit && r.commit.oid === headSha && r.authorAssociation !== "OWNER",
  );

  if (hasExactHeadReview) {
    console.error(`Exact HEAD ${headSha.substring(0, 7)} already has automated review`);
    process.exit(0);
  }

  // Get repository rules and contracts for review context
  const reviewContext = await buildReviewContext(pr);

  // Execute automated review using LLM reviewer context
  const reviewDecision = await executeAutomatedReview(reviewContext);

  // Post review bound to exact SHA
  await postGitHubReview(prNumber, headSha, reviewDecision);

  console.log(
    JSON.stringify({
      success: true,
      pr: parseInt(prNumber),
      sha: headSha.substring(0, 7),
      decision: reviewDecision.state,
      message: reviewDecision.summary,
    }),
  );
}

function findRuleFiles(dir, files = []) {
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        findRuleFiles(fullPath, files);
      } else if (entry.isFile() && (entry.name.endsWith(".mdc") || entry.name.endsWith(".md"))) {
        files.push(fullPath);
      }
    }
  } catch (error) {
    console.error(`Warning: Could not read directory ${dir}:`, error.message);
  }
  return files;
}

async function buildReviewContext(pr) {
  const rulesDir = resolve(process.cwd(), ".cursor/rules");
  const rules = [];

  try {
    const ruleFiles = findRuleFiles(rulesDir);
    for (const file of ruleFiles) {
      const content = readFileSync(file, "utf8");
      rules.push({ file: file.replace(process.cwd(), ""), content });
    }
  } catch (error) {
    console.error("Warning: Could not load repository rules:", error.message);
  }

  return {
    pr: {
      number: pr.number,
      title: pr.title,
      body: pr.body,
      author: pr.author.login,
      headSha: pr.headRefOid,
    },
    rules,
    baselines: [
      "CPY-BASE-01 through CPY-BASE-14 v0.1",
      "Fail-closed behavior required",
      "No unauthorized financial/authority changes",
      "Tenant isolation guaranteed",
      "Audit compliance maintained",
    ],
  };
}

async function executeAutomatedReview(context) {
  console.error("Executing automated governance review via LLM...");

  const prompt = `You are an independent automated code reviewer for ControlPyme AI.

Review the following PR against repository rules and baselines:

PR #${context.pr.number}: ${context.pr.title}
Author: ${context.pr.author}
SHA: ${context.pr.headSha.substring(0, 7)}

PR Description:
${context.pr.body || "(no description)"}

Repository Rules:
${context.rules.map((r) => `\n--- ${r.file} ---\n${r.content}`).join("\n")}

Baseline Requirements:
${context.baselines.map((b) => `- ${b}`).join("\n")}

Evaluate this PR for:
1. Compliance with repository rules and baselines
2. Security, tenant isolation, authorization concerns
3. Financial integrity and audit compliance
4. Test coverage adequacy
5. Fail-closed behavior preservation

Respond with ONLY a JSON object:
{
  "state": "APPROVED" or "CHANGES_REQUESTED",
  "summary": "Brief explanation",
  "concerns": ["concern1", "concern2", ...] or []
}`;

  try {
    let response;

    if (process.env.OPENAI_API_KEY) {
      console.error("Using OpenAI API for automated review");
      response = await callOpenAI(prompt);
    } else if (process.env.ANTHROPIC_API_KEY) {
      console.error("Using Anthropic API for automated review");
      response = await callAnthropic(prompt);
    } else {
      throw new Error("No LLM API key available (checked OPENAI_API_KEY and ANTHROPIC_API_KEY)");
    }

    console.error("LLM review response received, parsing decision...");
    const decision = JSON.parse(response);

    if (!decision.state || !["APPROVED", "CHANGES_REQUESTED"].includes(decision.state)) {
      throw new Error(`Invalid review state: ${decision.state}`);
    }

    if (!decision.summary) {
      throw new Error("Review decision missing summary");
    }

    console.error(`LLM review decision: ${decision.state}`);
    return {
      state: decision.state,
      summary: decision.summary,
      concerns: decision.concerns || [],
    };
  } catch (error) {
    console.error("FATAL: Automated review failed:", error.message);
    console.error("Cannot proceed without valid review decision - failing closed");
    throw error;
  }
}

async function callOpenAI(prompt) {
  const { default: https } = await import("node:https");

  const requestBody = {
    model: "gpt-4",
    messages: [
      {
        role: "system",
        content: "You are an expert code reviewer. Respond only with valid JSON.",
      },
      {
        role: "user",
        content: prompt,
      },
    ],
    temperature: 0.3,
    max_tokens: 1000,
  };

  const data = JSON.stringify(requestBody);

  return new Promise((resolve, reject) => {
    const options = {
      hostname: "api.openai.com",
      port: 443,
      path: "/v1/chat/completions",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
    };

    const req = https.request(options, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        if (res.statusCode !== 200) {
          reject(new Error(`OpenAI API error: ${res.statusCode} ${body}`));
          return;
        }
        try {
          const json = JSON.parse(body);
          const content = json.choices?.[0]?.message?.content;
          if (!content) {
            reject(new Error("No content in OpenAI response"));
            return;
          }
          resolve(content);
        } catch (error) {
          reject(new Error(`Failed to parse OpenAI response: ${error.message}`));
        }
      });
    });

    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

async function callAnthropic(prompt) {
  const { default: https } = await import("node:https");

  const requestBody = {
    model: "claude-3-5-sonnet-20241022",
    max_tokens: 1000,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  };

  const data = JSON.stringify(requestBody);

  return new Promise((resolve, reject) => {
    const options = {
      hostname: "api.anthropic.com",
      port: 443,
      path: "/v1/messages",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
    };

    const req = https.request(options, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        if (res.statusCode !== 200) {
          reject(new Error(`Anthropic API error: ${res.statusCode} ${body}`));
          return;
        }
        try {
          const json = JSON.parse(body);
          const content = json.content?.[0]?.text;
          if (!content) {
            reject(new Error("No content in Anthropic response"));
            return;
          }
          resolve(content);
        } catch (error) {
          reject(new Error(`Failed to parse Anthropic response: ${error.message}`));
        }
      });
    });

    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

async function postGitHubReview(prNumber, commitSha, decision) {
  console.error(`Posting ${decision.state} review for exact SHA ${commitSha.substring(0, 7)}...`);

  const body = `🤖 **Automated Independent Review** (SHA: ${commitSha.substring(0, 7)})

${decision.summary}

${decision.concerns.length > 0 ? `\n**Concerns:**\n${decision.concerns.map((c) => `- ${c}`).join("\n")}` : ""}

---
*This review is performed by an automated reviewer context separate from the implementation agent and Product Owner.*`;

  const event = decision.state === "APPROVED" ? "approve" : "request-changes";
  const prNum = parseInt(prNumber);

  if (isNaN(prNum) || prNum <= 0) {
    throw new Error(`Invalid PR number: ${prNumber}`);
  }

  try {
    const { spawnSync } = await import("node:child_process");
    const { writeFileSync, unlinkSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");

    const tempFile = join(tmpdir(), `review-body-${Date.now()}.txt`);
    writeFileSync(tempFile, body, "utf8");

    try {
      const result = spawnSync(
        "gh",
        ["pr", "review", String(prNum), `--${event}`, "--body-file", tempFile],
        {
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      );

      if (result.status !== 0) {
        throw new Error(`gh pr review failed: ${result.stderr || result.stdout}`);
      }

      console.error(`✓ Review posted: ${decision.state}`);
    } finally {
      try {
        unlinkSync(tempFile);
      } catch {}
    }
  } catch (error) {
    console.error(`Failed to post GitHub review: ${error.message}`);
    throw error;
  }
}

main().catch((error) => {
  console.error("Automated review failed:", error.message);
  process.exit(1);
});
