import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  loadOrchestrationManifest,
  listExecutableIssues,
  shareSerializationGroup,
} from "../../scripts/agent-orchestrator/manifest.mjs";
import { parseOrchestrationYaml } from "../../scripts/agent-orchestrator/yaml-lite.mjs";
import {
  assertAutomationEnabled,
  assertCursorApiKeyPresent,
  isAutomationEnabled,
  redactSecrets,
} from "../../scripts/agent-orchestrator/safety.mjs";
import { evaluateImplementPreflight } from "../../scripts/agent-orchestrator/preflight.mjs";
import {
  assertNoHeadDrift,
  evaluateMergeGate,
  isReviewCurrent,
  parseReviewResult,
  dispositionToCheckConclusion,
} from "../../scripts/agent-orchestrator/review-merge.mjs";
import {
  planAfterReview,
  nextRemediationAttempt,
  remediationAttemptsFromLabels,
  renderEvidenceComment,
  sanitizeEvidence,
} from "../../scripts/agent-orchestrator/remediation.mjs";
import {
  buildCursorCliInstallPlan,
  buildCursorCliInvocation,
  assertReviewDidNotMutateWorktree,
} from "../../scripts/agent-orchestrator/cursor-cli.mjs";
import {
  dispatchAfterImplement,
  dispatchAfterMerge,
  dispatchAfterReview,
  dispatchManagedCiGates,
  REQUIRED_CI_WORKFLOWS,
} from "../../scripts/agent-orchestrator/dispatch-chain.mjs";
import {
  assertNoUntrustedExecutionWithSecret,
  assertReviewerTrustBoundary,
  assertCheckoutsDisablePersistedCredentials,
  assertImplementWriteAuthAfterCursor,
  AGENT_WORKFLOW_FILES,
  envForUntrustedPrScripts,
} from "../../scripts/agent-orchestrator/trust-boundary.mjs";
import {
  buildContextBundle,
  bundleToPromptVars,
  extractBaselineIds,
  writeContextBundle,
} from "../../scripts/agent-orchestrator/context-bundle.mjs";
import { renderPrompt } from "../../scripts/agent-orchestrator/prompts.mjs";

const repoRoot = join(import.meta.dirname, "../..");

describe("orchestration manifest", () => {
  it("loads pinned CLI and serializes drizzle chain 38→39→40", () => {
    const manifest = loadOrchestrationManifest();
    expect(manifest.version).toBe(1);
    expect(manifest.cursor_cli.version).toBe("2026.09.08-6caf4ff");
    expect(manifest.cursor_cli.version).not.toContain("latest");
    expect(manifest.issues["38"]?.serialization_group).toBe("drizzle-migrations");
    expect(manifest.issues["39"]?.depends_on).toEqual([38]);
    expect(manifest.issues["40"]?.depends_on).toEqual([38, 39]);
    expect(shareSerializationGroup(manifest, 38, 39)).toBe(true);
    expect(listExecutableIssues(manifest, [37], {})).toEqual([38]);
    expect(
      listExecutableIssues(manifest, [37], { activeSerializationGroups: ["drizzle-migrations"] }),
    ).toEqual([]);
    expect(listExecutableIssues(manifest, [37, 38], {})).toEqual([39]);
    expect(listExecutableIssues(manifest, [37, 38, 39], {})).toEqual([40]);
  });

  it("parses sequence and nested maps from YAML subset", () => {
    const parsed = parseOrchestrationYaml(
      readFileSync(join(repoRoot, "quality/agent-orchestration.yml"), "utf8"),
    );
    expect(parsed.required_status_contexts).toContain("Independent Review");
    expect(parsed.cursor_cli.implement_args).toContain("--force");
    expect(parsed.cursor_cli.review_args).not.toContain("--force");
  });
});

describe("safety kill switch and secrets", () => {
  it("fail-closes when automation variable is absent or not literal true", () => {
    expect(isAutomationEnabled({})).toBe(false);
    expect(isAutomationEnabled({ CPY_AGENT_AUTOMATION_ENABLED: "TRUE" })).toBe(false);
    expect(() => assertAutomationEnabled({ CPY_AGENT_AUTOMATION_ENABLED: "false" })).toThrow(
      /AUTOMATION_DISABLED/,
    );
    expect(() => assertAutomationEnabled({ CPY_AGENT_AUTOMATION_ENABLED: "true" })).not.toThrow();
  });

  it("reports secret presence as boolean and never returns the value", () => {
    expect(() => assertCursorApiKeyPresent({})).toThrow(/existence=false/);
    const result = assertCursorApiKeyPresent({ CURSOR_API_KEY: "super-secret-value" });
    expect(result).toEqual({ cursorApiKeyPresent: true });
    expect(JSON.stringify(result)).not.toContain("super-secret");
    expect(
      redactSecrets("leak super-secret-value here", { CURSOR_API_KEY: "super-secret-value" }),
    ).toBe("leak [REDACTED_CURSOR_API_KEY] here");
    expect(sanitizeEvidence({ CURSOR_API_KEY: "abc", cursorApiKeyPresent: true })).toEqual({
      CURSOR_API_KEY: true,
      cursorApiKeyPresent: true,
    });
  });
});

describe("implement preflight", () => {
  const manifest = loadOrchestrationManifest();
  const env = { CPY_AGENT_AUTOMATION_ENABLED: "true", CURSOR_API_KEY: "x" };

  it("rejects open dependencies and busy serialization group", () => {
    const blocked = evaluateImplementPreflight({
      manifest,
      env,
      issue: { number: 38, state: "OPEN", title: "money" },
      mode: "implement",
      openPulls: [],
      closedDependencyIssues: [],
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toMatch(/DEPENDENCY_OPEN/);

    const busy = evaluateImplementPreflight({
      manifest,
      env,
      issue: { number: 39, state: "OPEN", title: "locking" },
      mode: "implement",
      openPulls: [
        {
          number: 99,
          state: "OPEN",
          headRefName: "agent/issue-38-money",
          labels: ["automation:managed"],
          issueNumbers: [38],
        },
      ],
      closedDependencyIssues: [
        { number: 37, state: "CLOSED" },
        { number: 38, state: "CLOSED" },
      ],
    });
    expect(busy.ok).toBe(false);
    expect(busy.reason).toMatch(/SERIALIZATION_BUSY/);
  });

  it("accepts ready issue when deps closed and group free", () => {
    const ok = evaluateImplementPreflight({
      manifest,
      env,
      issue: { number: 38, state: "OPEN", title: "Money primitives" },
      mode: "implement",
      openPulls: [],
      closedDependencyIssues: [{ number: 37, state: "CLOSED" }],
    });
    expect(ok.ok).toBe(true);
    expect(ok.branchName).toMatch(/^agent\/issue-38-/);
    expect(ok.cursorApiKeyPresent).toBe(true);
  });
});

describe("exact-head review and merge gates", () => {
  const manifest = loadOrchestrationManifest();

  it("rejects stale PASS from a previous SHA", () => {
    const reviewA = parseReviewResult(
      JSON.stringify({ disposition: "PASS", head_sha: "aaaaaaaaaaaa", summary: "ok" }),
      "aaaaaaaaaaaa",
    );
    expect(isReviewCurrent(reviewA, "bbbbbbbbbbbb")).toBe(false);
    expect(isReviewCurrent(reviewA, "aaaaaaaaaaaa")).toBe(true);

    const gate = evaluateMergeGate({
      pr: {
        state: "OPEN",
        draft: false,
        mergeable: true,
        headRefName: "agent/issue-38-x",
        headSha: "bbbbbbbbbbbb",
        labels: ["automation:managed"],
      },
      managedLabel: manifest.managed_label,
      agentBranchPrefix: manifest.agent_branch_prefix,
      requiredContexts: ["Quality", "Independent Review"],
      checkRuns: [
        { name: "Quality", headSha: "bbbbbbbbbbbb", status: "completed", conclusion: "success" },
        {
          name: "Independent Review",
          headSha: "aaaaaaaaaaaa",
          status: "completed",
          conclusion: "success",
        },
      ],
      independentReview: { headSha: "aaaaaaaaaaaa", disposition: "PASS" },
      remediationAttempts: 0,
      maxRemediationAttempts: 3,
      issueOpen: true,
    });
    expect(gate.ok).toBe(false);
    expect(gate.reason).toMatch(/STALE_OR_MISSING_INDEPENDENT_REVIEW/);
  });

  it("merges only when Independent Review PASS matches exact HEAD and checks are green", () => {
    const head = "cccccccccccc";
    const gate = evaluateMergeGate({
      pr: {
        state: "OPEN",
        draft: false,
        mergeable: true,
        headRefName: "agent/issue-38-x",
        headSha: head,
        labels: ["automation:managed"],
      },
      managedLabel: manifest.managed_label,
      agentBranchPrefix: manifest.agent_branch_prefix,
      requiredContexts: ["Quality", "Independent Review"],
      checkRuns: [
        { name: "Quality", headSha: head, status: "completed", conclusion: "success" },
        { name: "Independent Review", headSha: head, status: "completed", conclusion: "success" },
      ],
      independentReview: { headSha: head, disposition: "PASS" },
      remediationAttempts: 1,
      maxRemediationAttempts: 3,
      issueOpen: true,
    });
    expect(gate).toEqual({ ok: true, reason: "MERGE_GATE_OK", headSha: head });
    expect(() => assertNoHeadDrift(head, "dddddddddddd")).toThrow(/HEAD_DRIFT/);
    assertNoHeadDrift(head, head);
  });

  it("never auto-merges DECISION_REQUIRED, unmanaged PRs, or partial CI", () => {
    const head = "eeeeeeeeeeee";
    const base = {
      pr: {
        state: "OPEN",
        draft: false,
        mergeable: true,
        headRefName: "agent/issue-38-x",
        headSha: head,
        labels: ["automation:managed"],
      },
      managedLabel: manifest.managed_label,
      agentBranchPrefix: manifest.agent_branch_prefix,
      requiredContexts: ["Quality", "Independent Review"],
      checkRuns: [
        { name: "Quality", headSha: head, status: "completed", conclusion: "success" },
        { name: "Independent Review", headSha: head, status: "completed", conclusion: "success" },
      ],
      independentReview: { headSha: head, disposition: "PASS" },
      remediationAttempts: 0,
      maxRemediationAttempts: 3,
      issueOpen: true,
    };
    expect(evaluateMergeGate({ ...base, decisionRequired: true }).reason).toBe("DECISION_REQUIRED");
    expect(
      evaluateMergeGate({
        ...base,
        pr: { ...base.pr, headRefName: "feat/manual", labels: [] },
      }).reason,
    ).toBe("PR_NOT_MANAGED");
    expect(
      evaluateMergeGate({
        ...base,
        checkRuns: [
          { name: "Quality", headSha: head, status: "completed", conclusion: "failure" },
          { name: "Independent Review", headSha: head, status: "completed", conclusion: "success" },
        ],
      }).reason,
    ).toMatch(/CHECK_NOT_GREEN/);
  });

  it("maps dispositions to check conclusions", () => {
    expect(dispositionToCheckConclusion("PASS")).toBe("success");
    expect(dispositionToCheckConclusion("CHANGES_REQUIRED")).toBe("failure");
    expect(dispositionToCheckConclusion("DECISION_REQUIRED")).toBe("neutral");
  });
});

describe("remediation loop bounds", () => {
  it("allows three remediation attempts then AUTOMATION_BLOCKED", () => {
    expect(nextRemediationAttempt(0, 3).attempts).toBe(1);
    expect(nextRemediationAttempt(2, 3).ok).toBe(true);
    expect(nextRemediationAttempt(3, 3).status).toBe("AUTOMATION_BLOCKED");
    expect(planAfterReview("CHANGES_REQUIRED", 3, 3).action).toBe("STOP");
    expect(planAfterReview("DECISION_REQUIRED", 0, 3).action).toBe("STOP");
    expect(planAfterReview("PASS", 1, 3).action).toBe("MERGE_ELIGIBLE");
    expect(remediationAttemptsFromLabels(["automation:remediation-2", "automation:managed"])).toBe(
      2,
    );
  });

  it("renders idempotent evidence without secret values", () => {
    const body = renderEvidenceComment({
      kind: "review",
      exactHead: "abc",
      CURSOR_API_KEY: "nope",
      cursorApiKeyPresent: true,
    });
    expect(body).toContain("cpy-agent:evidence:review");
    expect(body).not.toContain("nope");
    expect(body).toContain('"cursorApiKeyPresent": true');
  });
});

describe("cursor CLI contract", () => {
  it("pins download URL and forbids --force on review", () => {
    const manifest = loadOrchestrationManifest();
    const plan = buildCursorCliInstallPlan(manifest.cursor_cli, "/tmp/cpy");
    expect(plan.url).toContain(manifest.cursor_cli.version);
    expect(plan.url).toContain("linux/x64");
    const review = buildCursorCliInvocation({
      binaryPath: plan.binaryPath,
      mode: "review",
      prompt: "review please",
      workspace: repoRoot,
      implementArgs: manifest.cursor_cli.implement_args,
      reviewArgs: manifest.cursor_cli.review_args,
    });
    expect(review.args).toContain("--mode");
    expect(review.args).toContain("ask");
    expect(review.args).not.toContain("--force");
    expect(() => assertReviewDidNotMutateWorktree(" M file.ts")).toThrow(
      /REVIEW_MUTATION_FORBIDDEN/,
    );
    assertReviewDidNotMutateWorktree("");
  });
});

describe("explicit dispatch chaining", () => {
  it("maps implement→CI gates→review, review PASS→merge, merge→continue without event recursion", () => {
    const head = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const afterImpl = dispatchAfterImplement({
      branch: "agent/issue-43-orch",
      pr_number: 44,
      head_sha: head,
    });
    expect(afterImpl.ci.map((c) => c.workflow)).toEqual([...REQUIRED_CI_WORKFLOWS]);
    expect(afterImpl.ci.every((c) => c.ref === "agent/issue-43-orch")).toBe(true);
    expect(afterImpl.review.workflow).toBe("agent-review.yml");
    expect(afterImpl.review.fields).toEqual({
      pr_number: "44",
      head_sha: head,
    });

    const gates = dispatchManagedCiGates({ branch: "agent/issue-43-orch", head_sha: head });
    expect(gates).toHaveLength(4);
    expect(gates.map((g) => g.workflow)).toEqual([
      "ci.yml",
      "codeql.yml",
      "artifacts.yml",
      "infra-validate.yml",
    ]);
    expect(() => dispatchManagedCiGates({ branch: "feat/manual", head_sha: head })).toThrow(
      /MANAGED_CI/,
    );

    const afterPass = dispatchAfterReview({ disposition: "PASS", pr_number: 44 });
    expect(afterPass?.workflow).toBe("agent-merge.yml");

    const afterChanges = dispatchAfterReview({
      disposition: "CHANGES_REQUIRED",
      pr_number: 44,
      issue_number: 38,
      findings_json: "[]",
    });
    expect(afterChanges?.workflow).toBe("agent-implement.yml");
    expect(afterChanges?.fields.mode).toBe("remediate");

    expect(dispatchAfterReview({ disposition: "DECISION_REQUIRED", pr_number: 44 })).toBeNull();
    expect(dispatchAfterMerge().workflow).toBe("agent-continue.yml");
  });

  it("encodes explicit CI + review workflow_dispatch in YAML (no PR-event CI recursion)", () => {
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");
    const merge = readFileSync(join(repoRoot, ".github/workflows/agent-merge.yml"), "utf8");
    const cont = readFileSync(join(repoRoot, ".github/workflows/agent-continue.yml"), "utf8");

    expect(implement).toContain("plan-dispatch-after-implement");
    expect(implement).toContain('gh workflow run "$wf" --ref "$BRANCH"');
    expect(implement).toContain("gh workflow run agent-review.yml");
    expect(implement).toContain("Explicitly dispatch required CI on managed branch");
    expect(implement).toContain("GITHUB_TOKEN pushes do not trigger pull_request CI");
    expect(implement).toContain("actions: write");
    for (const wf of REQUIRED_CI_WORKFLOWS) {
      expect(REQUIRED_CI_WORKFLOWS).toContain(wf);
    }
    expect(implement).toContain(".ci[].workflow");

    expect(review).toMatch(/workflow_dispatch:[\s\S]*pr_number:[\s\S]*head_sha:/);
    expect(review).toContain("gh workflow run agent-merge.yml");
    expect(review).toContain("check_run is evidence only");
    expect(review).toContain("ref: develop");
    expect(review).toContain("path: trusted");
    expect(review).toContain("path: pr-head");
    expect(review).toContain("build-context-bundle");
    expect(review).toContain("containsIssueBody");

    expect(merge).toContain("github.event_name == 'workflow_dispatch'");
    expect(merge).toContain("gh workflow run agent-continue.yml");
    expect(merge).not.toMatch(/if:[\s\S]*check_run\.name == 'Independent Review'/);
    // Quoted jq filter — unquoted `.headSha // empty` breaks under set -e.
    expect(merge).toContain("jq -r '.headSha // empty'");
    expect(merge).not.toMatch(/jq -r \.headSha \/\/ empty /);

    expect(cont).toContain("workflow_dispatch:");
    expect(cont).toContain("gh workflow run agent-implement.yml");
  });

  it("executes the real merge-gate headSha jq extraction used by agent-merge.yml", () => {
    const merge = readFileSync(join(repoRoot, ".github/workflows/agent-merge.yml"), "utf8");
    const match = merge.match(/jq -r '(\.headSha \/\/ empty)' \/tmp\/orch\/merge-output\.json/);
    expect(match?.[1]).toBe(".headSha // empty");

    const dir = mkdtempSync(join(tmpdir(), "merge-jq-"));
    const okPath = join(dir, "ok.json");
    const missingPath = join(dir, "missing.json");
    writeFileSync(
      okPath,
      JSON.stringify({ ok: true, reason: "MERGE_GATE_OK", headSha: "cccccccccccccccccccc" }),
    );
    writeFileSync(
      missingPath,
      JSON.stringify({ ok: false, reason: "STALE_OR_MISSING_INDEPENDENT_REVIEW" }),
    );

    const extractOk = spawnSync("jq", ["-r", ".headSha // empty", okPath], { encoding: "utf8" });
    expect(extractOk.status).toBe(0);
    expect(extractOk.stdout.trim()).toBe("cccccccccccccccccccc");

    const extractMissing = spawnSync("jq", ["-r", ".headSha // empty", missingPath], {
      encoding: "utf8",
    });
    expect(extractMissing.status).toBe(0);
    expect(extractMissing.stdout.trim()).toBe("");

    // Reproduce the broken unquoted form: shell splits on // and jq fails under set -e.
    const broken = spawnSync(
      "bash",
      ["-lc", `set -euo pipefail; jq -r .headSha // empty ${JSON.stringify(okPath)}`],
      { encoding: "utf8" },
    );
    expect(broken.status).not.toBe(0);

    const fixed = spawnSync(
      "bash",
      ["-lc", `set -euo pipefail; jq -r '.headSha // empty' ${JSON.stringify(okPath)}`],
      { encoding: "utf8" },
    );
    expect(fixed.status).toBe(0);
    expect(fixed.stdout.trim()).toBe("cccccccccccccccccccc");
  });
});

describe("trusted context bundle in real Cursor prompts", () => {
  const issueBody = [
    "## Acceptance criteria",
    "- Build a real context bundle with CPY-BASE-14 and D-PLAN-062.",
    "- Do not pass GH_TOKEN to Cursor.",
    "",
    "Epic: parent planning #35",
  ].join("\n");

  it("extracts baseline IDs and embeds issue/acceptance/baseline into rendered prompts", () => {
    expect(extractBaselineIds(issueBody)).toEqual(["CPY-BASE-14", "D-PLAN-062"]);

    const dir = mkdtempSync(join(tmpdir(), "bundle-"));
    const bundlePath = join(dir, "context-bundle.json");
    const bundle = buildContextBundle({
      kind: "implement",
      issue: {
        number: 43,
        title: "Orchestration v1",
        body: issueBody,
        state: "OPEN",
      },
      comments: [
        {
          id: 5621066109,
          author: "human",
          body: "Remediate with D-ARCH-001 and keep kill switch.",
          created_at: "2026-09-10T00:00:00Z",
        },
      ],
      parentEpic: {
        number: 35,
        title: "Agent epic",
        body: "Parent epic covering autonomous orchestration.",
      },
    });
    expect(bundle.acceptance_criteria_present).toBe(true);
    expect(bundle.baseline_ids).toEqual(
      expect.arrayContaining(["CPY-BASE-14", "D-PLAN-062", "D-ARCH-001"]),
    );
    writeContextBundle(bundle, bundlePath);

    const vars = {
      ...bundleToPromptVars(bundle, bundlePath),
      branch_name: "agent/issue-43-orch",
      base_branch: "develop",
      mode: "implement",
    };
    const implementPrompt = renderPrompt("implement", vars);
    expect(implementPrompt).toContain("## Acceptance criteria");
    expect(implementPrompt).toContain("CPY-BASE-14");
    expect(implementPrompt).toContain("D-PLAN-062");
    expect(implementPrompt).toContain(bundlePath);
    expect(implementPrompt).toContain("Parent epic covering autonomous orchestration");
    expect(implementPrompt).not.toMatch(/GH_TOKEN\s*=/);

    const reviewBundle = buildContextBundle({
      kind: "review",
      issue: { number: 43, title: "Orchestration v1", body: issueBody, state: "OPEN" },
      comments: [],
      parentEpic: { number: 35, title: "Agent epic", body: "Epic body" },
      pr: {
        number: 44,
        title: "agent: issue #43",
        body: "Closes #43\n\nBaseline CPY-BASE-01",
        head_sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        base: "develop",
      },
      diff: "diff --git a/x b/x\n+trusted bundle",
      checksSummary: [{ name: "Quality", status: "completed", conclusion: "success" }],
    });
    const reviewVars = {
      ...bundleToPromptVars(reviewBundle, bundlePath),
      head_sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    };
    const reviewPrompt = renderPrompt("review", reviewVars);
    expect(reviewPrompt).toContain("## Acceptance criteria");
    expect(reviewPrompt).toContain("Closes #43");
    expect(reviewPrompt).toContain("trusted bundle");
    expect(reviewPrompt).toContain("Quality: completed/success");
    expect(reviewPrompt).toContain("Do **not** use GH_TOKEN");
  });

  it("cli build-context-bundle + render-prompt prove real prompt contains issue data", () => {
    const dir = mkdtempSync(join(tmpdir(), "orch-bundle-"));
    const bundleInput = join(dir, "bundle-in.json");
    const bundleOutput = join(dir, "bundle-out.json");
    const promptInput = join(dir, "prompt-in.json");
    const promptOutput = join(dir, "prompt-out.json");
    const bundlePath = join(dir, "context-bundle.json");

    writeFileSync(
      bundleInput,
      JSON.stringify({
        kind: "implement",
        issue: { number: 43, title: "Orch", body: issueBody, state: "OPEN" },
        comments: [{ id: 1, author: "a", body: "Contract D-PLAN-049", created_at: "t" }],
        parentEpic: { number: 35, title: "Epic", body: "Epic text" },
        output_path: bundlePath,
      }),
    );
    const build = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/agent-orchestrator/cli.mjs"), "build-context-bundle"],
      {
        cwd: repoRoot,
        env: {
          ...process.env,
          AGENT_ORCHESTRATOR_INPUT: bundleInput,
          AGENT_ORCHESTRATOR_OUTPUT: bundleOutput,
        },
        encoding: "utf8",
      },
    );
    expect(build.status).toBe(0);
    const built = JSON.parse(readFileSync(bundleOutput, "utf8"));
    expect(built.acceptance_criteria_present).toBe(true);
    expect(built.baseline_ids).toEqual(expect.arrayContaining(["CPY-BASE-14", "D-PLAN-062"]));

    writeFileSync(
      promptInput,
      JSON.stringify({
        kind: "implement",
        bundle: JSON.parse(readFileSync(bundlePath, "utf8")),
        bundle_path: bundlePath,
        vars: {
          ...built.promptVars,
          branch_name: "agent/issue-43-x",
          base_branch: "develop",
          mode: "implement",
        },
      }),
    );
    const rendered = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/agent-orchestrator/cli.mjs"), "render-prompt"],
      {
        cwd: repoRoot,
        env: {
          ...process.env,
          AGENT_ORCHESTRATOR_INPUT: promptInput,
          AGENT_ORCHESTRATOR_OUTPUT: promptOutput,
        },
        encoding: "utf8",
      },
    );
    expect(rendered.status).toBe(0);
    const out = JSON.parse(readFileSync(promptOutput, "utf8"));
    expect(out.containsIssueBody).toBe(true);
    expect(out.containsBaselineIds).toBe(true);
    expect(out.prompt).toContain("Acceptance criteria");
    expect(out.prompt).toContain("CPY-BASE-14");
  });

  it("cli plan-dispatch-after-implement lists required CI before review", () => {
    const dir = mkdtempSync(join(tmpdir(), "orch-dispatch-"));
    const input = join(dir, "in.json");
    const output = join(dir, "out.json");
    writeFileSync(
      input,
      JSON.stringify({
        branch: "agent/issue-43-orch",
        pr_number: "44",
        head_sha: "cccccccccccccccccccccccccccccccccccccccc",
      }),
    );
    const result = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/agent-orchestrator/cli.mjs"), "plan-dispatch-after-implement"],
      {
        cwd: repoRoot,
        env: {
          ...process.env,
          AGENT_ORCHESTRATOR_INPUT: input,
          AGENT_ORCHESTRATOR_OUTPUT: output,
        },
        encoding: "utf8",
      },
    );
    expect(result.status).toBe(0);
    const plan = JSON.parse(readFileSync(output, "utf8"));
    expect(plan.requiredCiWorkflows).toEqual([...REQUIRED_CI_WORKFLOWS]);
    expect(plan.ci).toHaveLength(4);
    expect(plan.review.workflow).toBe("agent-review.yml");
  });

  it("implement and review workflows assert prompt contains issue body and omit GH_TOKEN from Cursor", () => {
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");
    expect(implement).toContain("build-context-bundle");
    expect(implement).toContain("containsIssueBody");
    expect(implement).toContain("no GH_TOKEN/GITHUB_TOKEN and no persisted git credentials");
    expect(implement).toContain("persist-credentials: false");
    expect(review).toContain("build trusted review context bundle");
    expect(review).toContain("containsIssueBody");
    expect(review).toContain("GH_TOKEN intentionally absent");
    expect(review).toContain("persist-credentials: false");
    // Cursor steps must not receive GH_TOKEN in their env block.
    expect(implement).not.toMatch(
      /Run Cursor Agent CLI[\s\S]{0,400}GH_TOKEN:\s*\$\{\{\s*secrets\.GITHUB_TOKEN/,
    );
    expect(review).not.toMatch(
      /Run fresh Independent Review[\s\S]{0,500}GH_TOKEN:\s*\$\{\{\s*secrets\.GITHUB_TOKEN/,
    );
  });
});

describe("reviewer trust boundary", () => {
  it("requires distinct trusted vs PR HEAD checkouts and strips secret for untrusted scripts", () => {
    const trusted = "/tmp/trusted-develop";
    const prHead = "/tmp/pr-head-data";
    expect(
      assertReviewerTrustBoundary({
        trustedCheckoutPath: trusted,
        prHeadCheckoutPath: prHead,
        commandCwd: trusted,
        env: {},
      }).prHeadIsDataOnly,
    ).toBe(true);
    expect(() =>
      assertReviewerTrustBoundary({
        trustedCheckoutPath: trusted,
        prHeadCheckoutPath: trusted,
        commandCwd: trusted,
        env: {},
      }),
    ).toThrow(/distinct/);

    expect(envForUntrustedPrScripts({ CURSOR_API_KEY: "sekrit", PATH: "/bin" })).toEqual({
      PATH: "/bin",
    });
    expect(() =>
      assertNoUntrustedExecutionWithSecret(["pnpm install --frozen-lockfile"], {
        cwd: prHead,
        prHeadCheckoutPath: prHead,
        env: { CURSOR_API_KEY: "sekrit" },
      }),
    ).toThrow(/CURSOR_API_KEY is present/);
    expect(
      assertNoUntrustedExecutionWithSecret(["pnpm install --frozen-lockfile"], {
        cwd: trusted,
        prHeadCheckoutPath: prHead,
        env: { CURSOR_API_KEY: "sekrit" },
      }).ok,
    ).toBe(true);
  });

  it("review workflow never installs from pr-head while secret is in scope", () => {
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");
    expect(review).toContain("Install dependencies from trusted develop only");
    expect(review).toContain("working-directory: trusted");
    expect(review).not.toMatch(/working-directory:\s*pr-head[\s\S]{0,200}pnpm install/);
    expect(review).toContain('REVIEW_WORKSPACE="$GITHUB_WORKSPACE/trusted"');
    expect(review).toContain('--trust --workspace "$REVIEW_WORKSPACE"');
    expect(review).not.toContain('--workspace "$PR_HEAD_PATH"');
    expect(review).toContain("unset CURSOR_API_KEY");
    expect(review).toContain("Assert trust boundary");
  });

  it("fails when a pre-agent checkout omits persist-credentials: false", () => {
    const bad = `
jobs:
  x:
    steps:
      - uses: actions/checkout@v4
        with:
          ref: develop
`;
    expect(() => assertCheckoutsDisablePersistedCredentials(bad, "bad.yml")).toThrow(
      /persist-credentials: false/,
    );

    const good = `
jobs:
  x:
    steps:
      - uses: actions/checkout@v4
        with:
          ref: develop
          persist-credentials: false
`;
    expect(assertCheckoutsDisablePersistedCredentials(good, "good.yml").checkoutCount).toBe(1);

    for (const file of AGENT_WORKFLOW_FILES) {
      const yaml = readFileSync(join(repoRoot, file), "utf8");
      expect(assertCheckoutsDisablePersistedCredentials(yaml, file).ok).toBe(true);
    }
  });

  it("requires implementer write auth only after Cursor (gh auth setup-git in push step)", () => {
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");
    expect(assertImplementWriteAuthAfterCursor(implement).ok).toBe(true);
    expect(implement).toContain("gh auth setup-git");
    expect(implement).toMatch(
      /Run Cursor Agent CLI[\s\S]*GITHUB_TOKEN:\s*""[\s\S]*Commit, push, upsert managed PR[\s\S]*gh auth setup-git/,
    );

    const inverted = `
      - name: Commit, push, upsert managed PR
        run: |
          gh auth setup-git
          git push
      - name: Run Cursor Agent CLI
        env:
          GITHUB_TOKEN: ""
        run: cursor-agent
`;
    expect(() => assertImplementWriteAuthAfterCursor(inverted)).toThrow(/must precede/);

    const missingAuth = `
      - name: Run Cursor Agent CLI
        env:
          GITHUB_TOKEN: ""
        run: unset GITHUB_TOKEN; cursor-agent
      - name: Commit, push, upsert managed PR
        run: git push
`;
    expect(() => assertImplementWriteAuthAfterCursor(missingAuth)).toThrow(/gh auth setup-git/);
  });
});

describe("orchestrator workflows and runbook", () => {
  it("ships workflows with least-privilege tokens and no secret interpolation into logs", () => {
    const files = [
      ".github/workflows/agent-implement.yml",
      ".github/workflows/agent-review.yml",
      ".github/workflows/agent-merge.yml",
      ".github/workflows/agent-continue.yml",
    ];
    for (const file of files) {
      const text = readFileSync(join(repoRoot, file), "utf8");
      expect(text).toContain("permissions:");
      expect(text).toContain("CPY_AGENT_AUTOMATION_ENABLED");
      expect(text).not.toMatch(/echo\s+.*\$\{\{\s*secrets\.CURSOR_API_KEY\s*\}\}/);
      expect(text).not.toMatch(/\bAKIA[0-9A-Z]{16}\b/);
      expect(text.toLowerCase()).not.toContain("aws_secret_access_key");
    }
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");
    expect(implement).toContain("CURSOR_API_KEY_PRESENT");
    expect(review).toContain("CURSOR_API_KEY_PRESENT");
    expect(review).toContain("--mode ask");
    expect(review).toMatch(/"\$BIN" -p --mode ask --output-format json/);
    expect(review).not.toMatch(/"\$BIN"[^\n]*--force/);
    expect(review).toContain("Independent Review");
    expect(implement).toContain("workflow_dispatch");
    expect(
      readFileSync(join(repoRoot, "docs/governance/AGENT_ORCHESTRATION_RUNBOOK.md"), "utf8"),
    ).toContain("Explicit dispatch chaining");
  });

  it("prohibits runtime ripgrep dependency in implement and review workflows", () => {
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");

    // Assert no runtime invocations of rg or ripgrep in workflow run commands
    expect(implement).not.toMatch(/\brg\s+/);
    expect(implement).not.toMatch(/\bripgrep\b/);
    expect(review).not.toMatch(/\brg\s+/);
    expect(review).not.toMatch(/\bripgrep\b/);

    // Allow rg in comments or step names, but not in actual run/shell commands
    const implementRunBlocks = implement.match(/run:\s*\|[\s\S]*?(?=\n\s{0,6}[^\s])/g) || [];
    const reviewRunBlocks = review.match(/run:\s*\|[\s\S]*?(?=\n\s{0,6}[^\s])/g) || [];

    for (const block of implementRunBlocks) {
      expect(block).not.toMatch(/\brg\s+/);
    }
    for (const block of reviewRunBlocks) {
      expect(block).not.toMatch(/\brg\s+/);
    }
  });

  it("trusted implement workflow executes formatting before write auth and commit-push", () => {
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");

    // Find positions of key operations
    const cursorStepMatch = implement.match(
      /- name: Run Cursor Agent CLI[\s\S]*?(?=\n\s{0,6}- name:)/,
    );
    expect(cursorStepMatch).toBeTruthy();

    const formatStepMatch = implement.match(
      /- name: Normalize formatting before trusted commit[\s\S]*?(?=\n\s{0,6}- name:)/,
    );
    expect(formatStepMatch).toBeTruthy();

    const pushStepMatch = implement.match(
      /- name: Commit, push, upsert managed PR[\s\S]*?(?=\n\s{0,6}- name:)/,
    );
    expect(pushStepMatch).toBeTruthy();

    // Assert ordering: Cursor → format → push
    const cursorPos = implement.indexOf(cursorStepMatch[0]);
    const formatPos = implement.indexOf(formatStepMatch[0]);
    const pushPos = implement.indexOf(pushStepMatch[0]);

    expect(formatPos).toBeGreaterThan(cursorPos);
    expect(pushPos).toBeGreaterThan(formatPos);

    // Assert format step executes both format:write and format
    expect(formatStepMatch[0]).toContain("pnpm format:write");
    expect(formatStepMatch[0]).toContain("pnpm format");

    // Assert format step has no GitHub write auth
    expect(formatStepMatch[0]).not.toContain("gh auth setup-git");
    expect(formatStepMatch[0]).toMatch(/GITHUB_TOKEN:\s*""/);
    expect(formatStepMatch[0]).toMatch(/GH_TOKEN:\s*""/);

    // Assert push step has write auth after formatting
    expect(pushStepMatch[0]).toContain("gh auth setup-git");

    // Verify format:write comes before format check by checking line order
    const lines = formatStepMatch[0].split("\n");
    const formatWriteLine = lines.findIndex((line) => line.trim() === "pnpm format:write");
    const formatCheckLine = lines.findIndex((line) => line.trim() === "pnpm format");
    expect(formatWriteLine).toBeGreaterThan(-1);
    expect(formatCheckLine).toBeGreaterThan(-1);
    expect(formatCheckLine).toBeGreaterThan(formatWriteLine);
  });

  it("completed required-CI failure triggers bounded remediation without reviewer Cursor", () => {
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");

    // Assert CI wait step produces ci_failed and findings_json outputs
    const ciWaitStep = review.match(
      /- name: Wait for required CI checks[\s\S]*?(?=\n\s{0,6}- name:)/,
    );
    expect(ciWaitStep).toBeTruthy();
    expect(ciWaitStep[0]).toContain('echo "ci_failed=true"');
    expect(ciWaitStep[0]).toContain('echo "findings_json=');
    expect(ciWaitStep[0]).toContain("required_ci_failed=true");
    expect(ciWaitStep[0]).toContain("required_ci_green=true");

    // Assert Cursor install and review steps are conditional on ci_failed != 'true'
    const cursorInstallStep = review.match(
      /- name: Install pinned Cursor Agent CLI[\s\S]*?(?=\n\s{0,6}- name:)/,
    );
    expect(cursorInstallStep).toBeTruthy();
    expect(cursorInstallStep[0]).toMatch(/if:\s*steps\.ci\.outputs\.ci_failed\s*!=\s*['"]true['"]/);

    const cursorReviewStep = review.match(
      /- name: Run fresh Independent Review[\s\S]*?(?=\n\s{0,6}- name:)/,
    );
    expect(cursorReviewStep).toBeTruthy();
    expect(cursorReviewStep[0]).toMatch(/if:\s*steps\.ci\.outputs\.ci_failed\s*!=\s*['"]true['"]/);

    // Assert complete-check step creates CHANGES_REQUIRED disposition when CI_FAILED is true
    const completeStep = review.match(
      /- name: Complete check and explicitly dispatch next stage[\s\S]*$/,
    );
    expect(completeStep).toBeTruthy();
    expect(completeStep[0]).toContain('if [ "${CI_FAILED:-false}" = "true" ]; then');
    expect(completeStep[0]).toContain('disposition:"CHANGES_REQUIRED"');
    expect(completeStep[0]).toContain('checkConclusion:"failure"');
    expect(completeStep[0]).toContain("Required CI failed before independent review");

    // Assert issue resolution even when normal issue step is skipped
    expect(completeStep[0]).toContain('RESOLVED_ISSUE="${ISSUE_NUMBER:-}"');
    expect(completeStep[0]).toContain(
      'if [ -z "$RESOLVED_ISSUE" ] || [ "$RESOLVED_ISSUE" = "0" ]; then',
    );
    expect(completeStep[0]).toContain(
      'PR_BODY=$(gh pr view "$PR_NUMBER" --repo "$GITHUB_REPOSITORY" --json body --jq .body)',
    );
    expect(completeStep[0]).toContain("Closes[[:space:]]+#([0-9]+)");

    // Assert fail-closed bootstrap guard before any PR lookup
    expect(completeStep[0]).toContain('if [ -z "${PR_NUMBER:-}" ] || [ -z "${HEAD_SHA:-}" ]; then');
    expect(completeStep[0]).toContain("BOOTSTRAP_FAILED");

    // Assert TRUSTED_OK flag gates all orchestrator node execution
    expect(completeStep[0]).toContain("TRUSTED_OK=false");
    expect(completeStep[0]).toContain('if [ "$TRUSTED_OK" = "true" ]; then');

    // Assert remediation dispatch with mode=remediate
    expect(completeStep[0]).toContain('elif [ "$ACTION" = "REMEDIATE" ]; then');
    expect(completeStep[0]).toContain("gh workflow run agent-implement.yml");
    expect(completeStep[0]).toContain('-f issue_number="$RESOLVED_ISSUE"');
    expect(completeStep[0]).toContain("-f mode=remediate");
    expect(completeStep[0]).toContain('-f pr_number="$PR_NUMBER"');
    expect(completeStep[0]).toContain('-f findings_json="$FINDINGS"');

    // Assert reviewer Cursor is not invoked when pre-review CI remediation occurs
    expect(completeStep[0]).toContain('echo "reviewer_cursor_invoked=false"');
    expect(completeStep[0]).toContain('echo "pre_review_ci_remediation=true"');
  });

  it("cli preflight fails closed without paid Cursor when disabled", () => {
    const dir = mkdtempSync(join(tmpdir(), "orch-"));
    const input = join(dir, "in.json");
    const output = join(dir, "out.json");
    writeFileSync(
      input,
      JSON.stringify({
        issue: { number: 38, state: "OPEN", title: "x" },
        mode: "implement",
        openPulls: [],
        closedDependencyIssues: [{ number: 37, state: "CLOSED" }],
      }),
    );
    const result = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/agent-orchestrator/cli.mjs"), "preflight"],
      {
        cwd: repoRoot,
        env: { ...process.env, AGENT_ORCHESTRATOR_INPUT: input, AGENT_ORCHESTRATOR_OUTPUT: output },
        encoding: "utf8",
      },
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toMatch(/AUTOMATION_DISABLED/);
  });
});
