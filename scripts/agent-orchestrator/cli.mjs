#!/usr/bin/env node
/**
 * CLI entrypoints for agent orchestration.
 * External Cursor invocation is injectable via AGENT_ORCHESTRATOR_DRY_RUN=1 (no CLI install/run).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  buildCursorCliInstallPlan,
  buildCursorCliInvocation,
  assertReviewDidNotMutateWorktree,
} from "./cursor-cli.mjs";
import { loadOrchestrationManifest, listExecutableIssues, getIssuePlan } from "./manifest.mjs";
import { evaluateImplementPreflight } from "./preflight.mjs";
import {
  parseReviewResult,
  evaluateMergeGate,
  assertNoHeadDrift,
  dispositionToCheckConclusion,
} from "./review-merge.mjs";
import {
  planAfterReview,
  renderEvidenceComment,
  remediationAttemptsFromLabels,
  remediationLabel,
  sanitizeEvidence,
} from "./remediation.mjs";
import { renderPrompt } from "./prompts.mjs";
import { isAutomationEnabled, redactSecrets, assertAutomationEnabled } from "./safety.mjs";
import { buildContextBundle, writeContextBundle, bundleToPromptVars } from "./context-bundle.mjs";
import { dispatchAfterImplement, REQUIRED_CI_WORKFLOWS } from "./dispatch-chain.mjs";

const command = process.argv[2];

function readJsonInput() {
  const path = process.env.AGENT_ORCHESTRATOR_INPUT;
  if (!path) throw new Error("AGENT_ORCHESTRATOR_INPUT is required");
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJsonOutput(payload) {
  const path = process.env.AGENT_ORCHESTRATOR_OUTPUT;
  const text = JSON.stringify(sanitizeEvidence(payload), null, 2);
  if (path) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${text}\n`, "utf8");
  }
  process.stdout.write(`${text}\n`);
}

function gh(args, env = process.env) {
  const result = spawnSync("gh", args, { encoding: "utf8", env });
  if (result.status !== 0) {
    throw new Error(redactSecrets(`gh ${args.join(" ")}\n${result.stderr}`, env));
  }
  return result.stdout;
}

function git(args, cwd, env = process.env) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env });
  if (result.status !== 0) {
    throw new Error(redactSecrets(`git ${args.join(" ")}\n${result.stderr}`, env));
  }
  return result.stdout;
}

async function cmdPreflight() {
  const input = readJsonInput();
  const manifest = loadOrchestrationManifest();
  const result = evaluateImplementPreflight({
    manifest,
    env: process.env,
    issue: input.issue,
    mode: input.mode,
    openPulls: input.openPulls ?? [],
    closedDependencyIssues: input.closedDependencyIssues ?? [],
  });
  writeJsonOutput(result);
  if (!result.ok) process.exitCode = 2;
}

async function cmdContinue() {
  const input = readJsonInput();
  const manifest = loadOrchestrationManifest();
  if (!isAutomationEnabled(process.env, manifest.kill_switch_variable)) {
    writeJsonOutput({ ok: false, reason: "AUTOMATION_DISABLED", nextIssues: [] });
    return;
  }
  const nextIssues = listExecutableIssues(manifest, input.closedIssueNumbers ?? [], {
    openIssueNumbers: input.openIssueNumbers ?? [],
    activeSerializationGroups: input.activeSerializationGroups ?? [],
  });
  writeJsonOutput({
    ok: true,
    nextIssues,
    plans: nextIssues.map((n) => getIssuePlan(manifest, n)),
  });
}

async function cmdMergeGate() {
  const input = readJsonInput();
  const manifest = loadOrchestrationManifest();
  assertAutomationEnabled(process.env, manifest.kill_switch_variable);
  const result = evaluateMergeGate({
    pr: input.pr,
    managedLabel: manifest.managed_label,
    agentBranchPrefix: manifest.agent_branch_prefix,
    requiredContexts: manifest.required_status_contexts,
    checkRuns: input.checkRuns ?? [],
    independentReview: input.independentReview ?? null,
    remediationAttempts: input.remediationAttempts ?? 0,
    maxRemediationAttempts: manifest.max_remediation_attempts,
    issueOpen: input.issueOpen !== false,
    decisionRequired: Boolean(input.decisionRequired),
    automationBlocked: Boolean(input.automationBlocked),
  });
  if (result.ok && input.liveHeadSha) {
    assertNoHeadDrift(result.headSha, input.liveHeadSha);
  }
  writeJsonOutput(result);
  if (!result.ok) process.exitCode = 2;
}

async function cmdPlanRemediation() {
  const input = readJsonInput();
  const manifest = loadOrchestrationManifest();
  const attempts = input.remediationAttempts ?? remediationAttemptsFromLabels(input.labels ?? []);
  const plan = planAfterReview(input.disposition, attempts, manifest.max_remediation_attempts);
  writeJsonOutput({
    ...plan,
    nextLabel: plan.action === "REMEDIATE" ? remediationLabel(plan.attempts) : null,
  });
  if (plan.action === "STOP") process.exitCode = 2;
}

async function cmdReviewParse() {
  const input = readJsonInput();
  const parsed = parseReviewResult(input.raw, input.headSha);
  writeJsonOutput({
    ...parsed,
    checkConclusion: dispositionToCheckConclusion(parsed.disposition),
  });
}

async function cmdEvidence() {
  const input = readJsonInput();
  const body = renderEvidenceComment(input.evidence ?? input);
  writeJsonOutput({ body });
}

async function cmdCursorDryContract() {
  const manifest = loadOrchestrationManifest();
  const install = buildCursorCliInstallPlan(manifest.cursor_cli, "/tmp/cpy-cursor-cli");
  const implement = buildCursorCliInvocation({
    binaryPath: install.binaryPath,
    mode: "implement",
    prompt: "test",
    workspace: process.cwd(),
    implementArgs: manifest.cursor_cli.implement_args,
    reviewArgs: manifest.cursor_cli.review_args,
  });
  const review = buildCursorCliInvocation({
    binaryPath: install.binaryPath,
    mode: "review",
    prompt: "test",
    workspace: process.cwd(),
    implementArgs: manifest.cursor_cli.implement_args,
    reviewArgs: manifest.cursor_cli.review_args,
  });
  writeJsonOutput({
    version: install.version,
    url: install.url,
    implementArgs: implement.args,
    reviewArgs: review.args,
    reviewHasForce: review.args.includes("--force"),
  });
}

async function cmdAssertCleanWorktree() {
  const cwd = process.env.GITHUB_WORKSPACE ?? process.cwd();
  const status = git(["status", "--porcelain"], cwd);
  assertReviewDidNotMutateWorktree(status);
  writeJsonOutput({ ok: true, clean: true });
}

async function cmdRenderPrompt() {
  const input = readJsonInput();
  const vars = { ...(input.vars ?? {}) };
  if (input.bundle && input.bundle_path) {
    Object.assign(vars, bundleToPromptVars(input.bundle, input.bundle_path));
  }
  const text = renderPrompt(input.kind, vars);
  writeJsonOutput({
    prompt: text,
    promptPresent: text.length > 0,
    containsIssueBody:
      Boolean(vars.issue_body) && text.includes(String(vars.issue_body).slice(0, 80)),
    containsBaselineIds: Boolean(vars.baseline_ids) && text.includes(String(vars.baseline_ids)),
    contextBundlePath: vars.context_bundle_path ?? null,
  });
}

async function cmdBuildContextBundle() {
  const input = readJsonInput();
  const bundle = buildContextBundle(input);
  const path = input.output_path ?? "/tmp/orch/context-bundle.json";
  writeContextBundle(bundle, path);
  writeJsonOutput({
    path,
    baseline_ids: bundle.baseline_ids,
    acceptance_criteria_present: bundle.acceptance_criteria_present,
    promptVars: bundleToPromptVars(bundle, path),
  });
}

async function cmdPlanDispatchAfterImplement() {
  const input = readJsonInput();
  const plan = dispatchAfterImplement({
    branch: input.branch,
    pr_number: input.pr_number,
    head_sha: input.head_sha,
  });
  writeJsonOutput({
    ...plan,
    requiredCiWorkflows: REQUIRED_CI_WORKFLOWS,
  });
}

const handlers = {
  preflight: cmdPreflight,
  continue: cmdContinue,
  "merge-gate": cmdMergeGate,
  "plan-remediation": cmdPlanRemediation,
  "review-parse": cmdReviewParse,
  evidence: cmdEvidence,
  "cursor-contract": cmdCursorDryContract,
  "assert-clean-worktree": cmdAssertCleanWorktree,
  "render-prompt": cmdRenderPrompt,
  "build-context-bundle": cmdBuildContextBundle,
  "plan-dispatch-after-implement": cmdPlanDispatchAfterImplement,
};

if (!command || !handlers[command]) {
  process.stderr.write(`Usage: agent-orchestrator <${Object.keys(handlers).join("|")}>\n`);
  process.exit(1);
}

handlers[command]().catch((error) => {
  process.stderr.write(`${redactSecrets(String(error?.stack ?? error), process.env)}\n`);
  process.exit(1);
});
