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
} from "../../scripts/agent-orchestrator/dispatch-chain.mjs";
import {
  assertNoUntrustedExecutionWithSecret,
  assertReviewerTrustBoundary,
  envForUntrustedPrScripts,
} from "../../scripts/agent-orchestrator/trust-boundary.mjs";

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
  it("maps implement→review, review PASS→merge, merge→continue without event recursion", () => {
    const afterImpl = dispatchAfterImplement({
      pr_number: 44,
      head_sha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    });
    expect(afterImpl.workflow).toBe("agent-review.yml");
    expect(afterImpl.fields).toEqual({
      pr_number: "44",
      head_sha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    });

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

  it("encodes explicit workflow_dispatch chain in YAML workflows", () => {
    const implement = readFileSync(join(repoRoot, ".github/workflows/agent-implement.yml"), "utf8");
    const review = readFileSync(join(repoRoot, ".github/workflows/agent-review.yml"), "utf8");
    const merge = readFileSync(join(repoRoot, ".github/workflows/agent-merge.yml"), "utf8");
    const cont = readFileSync(join(repoRoot, ".github/workflows/agent-continue.yml"), "utf8");

    expect(implement).toContain("gh workflow run agent-review.yml");
    expect(implement).toContain("Explicitly dispatch Independent Review");
    expect(implement).toContain("actions: write");

    expect(review).toMatch(/workflow_dispatch:[\s\S]*pr_number:[\s\S]*head_sha:/);
    expect(review).toContain("gh workflow run agent-merge.yml");
    expect(review).toContain("check_run is evidence only");
    expect(review).toContain("ref: develop");
    expect(review).toContain("path: trusted");
    expect(review).toContain("path: pr-head");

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
    expect(review).toContain('--workspace "$PR_HEAD_PATH"');
    expect(review).toContain("unset CURSOR_API_KEY");
    expect(review).toContain("Assert trust boundary");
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
