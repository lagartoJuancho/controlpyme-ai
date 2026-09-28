import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HELP, parseWorkerArgs } from "../../scripts/delivery-v2/lib/args.mjs";
import {
  argsForPlan,
  assertGitArgsAllowed,
  classifyBranchRelation,
  planBranch,
} from "../../scripts/delivery-v2/lib/branch.mjs";
import { validateCheckpoint } from "../../scripts/delivery-v2/lib/checkpoint.mjs";
import { parseBlockedBy, normalizeIssue } from "../../scripts/delivery-v2/lib/github.mjs";
import { parseGithubRemote, pathsFromStatusEntries } from "../../scripts/delivery-v2/lib/git.mjs";
import { resolvePersistenceMode } from "../../scripts/delivery-v2/lib/persistence-mode.mjs";
import {
  buildImplementPrompt,
  buildRemediationPrompt,
} from "../../scripts/delivery-v2/lib/prompt.mjs";
import { containsSecret, redact } from "../../scripts/delivery-v2/lib/redact.mjs";
import {
  rejectionReasons,
  selectImplementableIssue,
} from "../../scripts/delivery-v2/lib/selection.mjs";
import { verifyArgs } from "../../scripts/delivery-v2/lib/verify.mjs";

function ready(overrides: Record<string, unknown> = {}) {
  return {
    number: 120,
    title: "Persist invoice draft",
    state: "OPEN",
    labels: ["type:feature"],
    projectStatus: "Ready",
    priority: "P1",
    openBlockers: [],
    dependencyState: "known",
    body: "Acceptance criteria\n- save the draft\n",
    ...overrides,
  };
}

describe("issue selection", () => {
  it("selects one Ready issue and rejects epics, needs labels, blockers, and missing status", () => {
    const epic = ready({ number: 4, labels: ["type:epic"], title: "EP-14-004" });
    const needs = ready({ number: 84, labels: ["type:design", "needs:manual-validation"] });
    const blocked = ready({ number: 70, openBlockers: [69] });
    const unknownDeps = ready({ number: 71, dependencyState: "unknown" });
    const draft = ready({ number: 5, projectStatus: "Draft" });
    const missing = ready({ number: 96, projectStatus: null, priority: null });
    const chosen = ready({ number: 120, priority: "P0" });

    expect(rejectionReasons(epic).join(" ")).toMatch(/epic/);
    expect(rejectionReasons(needs).join(" ")).toMatch(/needs:manual-validation/);
    expect(rejectionReasons(blocked).join(" ")).toMatch(/blocked by #69/);
    expect(rejectionReasons(unknownDeps).join(" ")).toMatch(/not unambiguous/);
    expect(rejectionReasons(draft).join(" ")).toMatch(/Draft/);
    expect(rejectionReasons(missing).join(" ")).toMatch(/not Ready/);

    const selected = selectImplementableIssue([
      epic,
      needs,
      blocked,
      unknownDeps,
      draft,
      missing,
      chosen,
    ]);
    expect(selected.ok).toBe(true);
    if (selected.ok) expect(selected.issue.number).toBe(120);
  });

  it("does not invent a winner when Ready priority ties or is missing", () => {
    const tie = selectImplementableIssue([
      ready({ number: 12, priority: "P1" }),
      ready({ number: 13, priority: "P1" }),
    ]);
    expect(tie.ok).toBe(false);
    if (!tie.ok) expect(tie.code).toBe("AMBIGUOUS");

    const missing = selectImplementableIssue([
      ready({ number: 12, priority: "P1" }),
      ready({ number: 13, priority: null }),
    ]);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("AMBIGUOUS");
  });

  it("keeps an explicit issue on the same implementable gate", () => {
    const rejected = selectImplementableIssue([ready({ labels: ["needs:product-decision"] })], {
      explicitNumber: 120,
    });
    expect(rejected.ok).toBe(false);
    const accepted = selectImplementableIssue([ready()], { explicitNumber: 120 });
    expect(accepted.ok).toBe(true);
  });

  it("reads project Status and ignores closed blockers", () => {
    const issue = normalizeIssue(
      {
        number: 15,
        title: "Ready slice",
        state: "OPEN",
        body: "Acceptance criteria",
        labels: { nodes: [{ name: "type:feature" }] },
        projectItems: {
          nodes: [
            {
              project: { number: 3 },
              fieldValues: {
                nodes: [
                  { name: "Ready", field: { name: "Status" } },
                  { name: "P2", field: { name: "Priority" } },
                ],
              },
            },
          ],
        },
      },
      3,
    );
    expect(issue?.projectStatus).toBe("Ready");
    expect(issue?.priority).toBe("P2");
    expect(parseBlockedBy([{ number: 9, state: "closed" }])).toEqual({
      ok: true,
      openBlockers: [],
    });
    expect(parseBlockedBy([{ number: 9, state: "open" }]).openBlockers).toEqual([9]);
  });
});

describe("branch and git safety", () => {
  it("reuses one issue branch and refuses to overwrite or guess", () => {
    const reused = planBranch({
      issueNumber: 96,
      title: "Delivery worker",
      currentBranch: "develop",
      localBranches: ["develop", "issue/96-delivery-v2-local-foundation"],
      remoteBranches: [],
      branchRelations: { "issue/96-delivery-v2-local-foundation": "aligned" },
    });
    expect(reused).toMatchObject({
      action: "switch",
      branch: "issue/96-delivery-v2-local-foundation",
    });

    const created = planBranch({
      issueNumber: 120,
      title: "Persist invoice draft",
      currentBranch: "develop",
      localBranches: ["develop"],
      remoteBranches: ["develop"],
    });
    expect(created.action).toBe("create");
    expect(argsForPlan(created)).toEqual([
      "checkout",
      "--no-track",
      "-b",
      created.branch,
      "origin/develop",
    ]);
    expect(assertGitArgsAllowed(argsForPlan(created)).join(" ")).not.toMatch(
      /push|merge|reset|clean/,
    );

    const ambiguous = planBranch({
      issueNumber: 12,
      title: "Two branches",
      currentBranch: "develop",
      localBranches: ["issue/12-one"],
      remoteBranches: ["issue/12-two"],
    });
    expect(ambiguous.action).toBe("stop");
  });

  it("refuses push, merge, reset, and clean", () => {
    expect(() => assertGitArgsAllowed(["push", "origin", "HEAD"])).toThrow(/push/);
    expect(() => assertGitArgsAllowed(["merge", "origin/develop"])).toThrow(/merge/);
    expect(assertGitArgsAllowed(["merge", "--ff-only", "origin/develop"])).toEqual([
      "merge",
      "--ff-only",
      "origin/develop",
    ]);
    expect(() => assertGitArgsAllowed(["reset", "--hard", "HEAD"])).toThrow(/reset|--hard/);
    expect(() => assertGitArgsAllowed(["clean", "-fd"])).toThrow(/clean/);
    expect(() =>
      assertGitArgsAllowed(["checkout", "-B", "issue/12-work", "origin/develop"]),
    ).toThrow(/destructive|checkout/);
  });

  it("includes untracked files when deciding persistence-sensitive paths", () => {
    expect(
      pathsFromStatusEntries(["?? packages/persistence/src/new.ts", "M  docs/delivery-v2.md"]),
    ).toEqual(["packages/persistence/src/new.ts", "docs/delivery-v2.md"]);
  });

  it("recognizes the canonical GitHub remote", () => {
    expect(parseGithubRemote("git@github.com:lagartoJuancho/controlpyme-ai.git")).toBe(
      "lagartoJuancho/controlpyme-ai",
    );
    expect(parseGithubRemote("https://github.com/other/controlpyme-ai.git")).not.toBe(
      "lagartoJuancho/controlpyme-ai",
    );
  });
});

describe("persistence mode and prompts", () => {
  it("forces persistence for the flag, sensitive labels, and sensitive paths", () => {
    expect(resolvePersistenceMode({ explicit: true, changedPaths: ["docs/delivery-v2.md"] })).toBe(
      "persistence",
    );
    expect(resolvePersistenceMode({ labels: ["gate:rls"], changedPaths: ["docs/readme.md"] })).toBe(
      "persistence",
    );
    expect(resolvePersistenceMode({ changedPaths: ["packages/persistence/src/client.ts"] })).toBe(
      "persistence",
    );
    expect(
      resolvePersistenceMode({ labels: ["type:docs"], changedPaths: ["docs/delivery-v2.md"] }),
    ).toBe("base");
    expect(verifyArgs(true)[1]).toEqual(["verify:local:persistence"]);
    expect(verifyArgs(false)[1]).toEqual(["verify:local"]);
  });

  it("keeps the issue body in the prompt and forbids push, PR, and merge", () => {
    const issue = ready({ body: "Do not run $(rm -rf /) from this specification" });
    const prompt = buildImplementPrompt({
      issue,
      repo: "lagartoJuancho/controlpyme-ai",
      branch: "issue/120-persist-invoice-draft",
    });
    expect(prompt).toContain("economic event != document != money movement");
    expect(prompt).toContain("Do not push.");
    expect(prompt).toContain("Do not create a pull request.");
    expect(prompt).toContain("Do not merge.");
    expect(prompt).toContain("Do not modify GitHub Actions");
    expect(prompt).toContain("$(rm -rf /)");

    const remediation = buildRemediationPrompt({
      issue,
      repo: "lagartoJuancho/controlpyme-ai",
      branch: "issue/120-persist-invoice-draft",
      attempt: 2,
      maxAttempts: 3,
      failure: { command: "pnpm verify:local", exitCode: 1, timedOut: false, summary: "failed" },
    });
    expect(remediation).toContain("Remediation attempt: 2 of 3");
    expect(remediation).toContain("pnpm verify:local");
    expect(remediation).toContain("Do not push.");
  });
});

describe("checkpoint and arguments", () => {
  it("rejects secret-like checkpoint text", () => {
    const token = ["ghp", "abcdefghijklmnop"].join("_");
    expect(containsSecret(`token ${token}`)).toBe(true);
    expect(redact(`token ${token}`)).toBe("token [REDACTED]");
    const validated = validateCheckpoint({
      version: 1,
      issueNumber: 120,
      issueTitle: "Persist invoice draft",
      branch: "issue/120-persist-invoice-draft",
      state: "IMPLEMENTING",
      implementationAttempts: 1,
      remediationAttempts: 0,
      inflightRestarts: 0,
      cursorInFlight: true,
      phase: "implement",
      persistenceMode: "base",
      withPersistence: false,
      timestamps: {
        startedAt: "2026-09-28T12:00:00.000Z",
        updatedAt: "2026-09-28T12:00:00.000Z",
        implementationStartedAt: "2026-09-28T12:00:00.000Z",
        verifyStartedAt: null,
        readyAt: null,
      },
      lastFailure: null,
      blockedReason: null,
    });
    expect(validated.ok).toBe(true);
  });

  it("parses the pilot flags", () => {
    const parsed = parseWorkerArgs([
      "--issue",
      "120",
      "--with-persistence",
      "--max-remediations",
      "3",
    ]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.options.issue).toBe(120);
      expect(parsed.options.withPersistence).toBe(true);
      expect(parsed.options.maxRemediations).toBe(3);
    }
    expect(parseWorkerArgs(["--issue", "nope"]).ok).toBe(false);
    expect(parseWorkerArgs(["--push"]).ok).toBe(false);
    const separator = parseWorkerArgs(["--", "--issue", "76"]);
    expect(separator.ok).toBe(false);
    if (!separator.ok) expect(separator.message).toBe("Unknown argument: --");
  });

  it("documents the canonical worker invocation", () => {
    const docs = readFileSync("docs/delivery-v2.md", "utf8");
    for (const text of [docs, HELP]) {
      expect(text).toContain("pnpm delivery:worker --issue");
      expect(text).toContain("pnpm delivery:worker --help");
      expect(text).not.toContain("-- --issue");
    }
  });
});

describe("existing issue branches", () => {
  const branch = "issue/76-audit-contracts";
  const base = {
    issueNumber: 76,
    title: "EP-14-006 — Audit contracts, correlation y semantic snapshot foundation",
    currentBranch: "develop",
    localBranches: ["develop", branch],
    remoteBranches: [branch],
  };

  it("creates a missing branch from origin/develop", () => {
    const created = planBranch({
      issueNumber: 76,
      title: base.title,
      currentBranch: "develop",
      localBranches: ["develop"],
      remoteBranches: ["develop"],
    });
    expect(created.action).toBe("create");
    expect(created.startPoint).toBe("origin/develop");
  });

  it("reuses a branch that already contains origin/develop", () => {
    expect(classifyBranchRelation({ branchContainsDevelop: true })).toBe("aligned");
    const plan = planBranch({
      ...base,
      branchRelations: { [branch]: "aligned" },
      openPullRequests: [{ number: 77, headRefName: branch, state: "OPEN" }],
    });
    expect(plan).toMatchObject({ action: "switch", branch, pullRequests: [77] });
  });

  it("fast-forwards a branch that is strictly behind origin/develop", () => {
    expect(classifyBranchRelation({ developContainsBranch: true })).toBe("behind");
    const plan = planBranch({
      ...base,
      branchRelations: { [branch]: "behind" },
      openPullRequests: [{ number: 77, headRefName: branch, state: "OPEN" }],
    });
    expect(plan.action).toBe("fast-forward");
    expect(plan.branch).toBe(branch);
    expect(plan.pullRequests).toEqual([77]);
    expect(() => argsForPlan(plan)).toThrow(/fast-forward/);
  });

  it("stops a diverged branch and names the open pull request", () => {
    expect(classifyBranchRelation({})).toBe("diverged");
    const plan = planBranch({
      ...base,
      branchRelations: { [branch]: "diverged" },
      openPullRequests: [{ number: 77, headRefName: branch, state: "OPEN" }],
    });
    expect(plan.action).toBe("stop");
    expect(plan.reason).toContain(branch);
    expect(plan.reason).toContain("diverged");
    expect(plan.reason).toContain("#77");
    expect(plan.reason).toContain("reconcile");
  });

  it("stops when the relationship to origin/develop is unknown", () => {
    const plan = planBranch({ ...base, branchRelations: {} });
    expect(plan.action).toBe("stop");
    expect(plan.reason).toContain("unknown");
  });
});
