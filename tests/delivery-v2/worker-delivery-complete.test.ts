import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assertNoWorkflowRun } from "../../scripts/delivery-v2/lib/ci.mjs";
import { publishLocalReady } from "../../scripts/delivery-v2/lib/publish.mjs";
import { createGithub, pullRequestMergeability } from "../../scripts/delivery-v2/lib/github.mjs";
import { evaluateFinalGates } from "../../scripts/delivery-v2/lib/gates.mjs";
import {
  createFileCheckpoint,
  sanitizeCheckpoint,
  validateCheckpoint,
} from "../../scripts/delivery-v2/lib/checkpoint.mjs";
import { CHECKPOINT_VERSION } from "../../scripts/delivery-v2/lib/constants.mjs";
import { runDeliveryWorker } from "../../scripts/delivery-v2/lib/run-worker.mjs";

function ready(overrides: Record<string, unknown> = {}) {
  return {
    number: 120,
    title: "Persist invoice draft",
    state: "OPEN",
    labels: ["type:feature"],
    projectStatus: "Ready",
    priority: "P1",
    openBlockers: [] as number[],
    dependencyState: "known",
    body: "Acceptance criteria\n- save the draft\n",
    ...overrides,
  };
}

function memoryCheckpoint(initial: Record<string, unknown> | null = null) {
  let value = initial;
  const states: string[] = [];
  const snapshots: Record<string, unknown>[] = [];
  return {
    states,
    snapshots,
    history: [] as Record<string, unknown>[],
    archiveSuffix: [] as string[],
    load() {
      return { corrupt: false, value: value ? structuredClone(value) : null };
    },
    archive(next: Record<string, unknown>, opts?: { suffix?: string }) {
      this.history.push(structuredClone(next));
      this.archiveSuffix.push(opts?.suffix || "blocked");
      return { ok: true, path: `.delivery-v2/history/memory-${opts?.suffix || "blocked"}.json` };
    },
    clear() {
      value = null;
      return { ok: true };
    },
    save(next: Record<string, unknown>) {
      const validated = validateCheckpoint(sanitizeCheckpoint(next));
      if (!validated.ok) throw new Error(validated.message);
      value = validated.value;
      snapshots.push(structuredClone(validated.value));
      states.push(validated.value.state);
    },
    read() {
      return value ? structuredClone(value) : null;
    },
  };
}

type HarnessOpts = Record<string, unknown>;

function deliveryHarness(overrides: HarnessOpts = {}) {
  const issue = ready((overrides.issue as Record<string, unknown>) || {});
  const nextIssue = ready({
    number: 121,
    title: "Next ready task",
    ...(overrides.nextIssue as Record<string, unknown>),
  });
  const issues = (overrides.issues as ReturnType<typeof ready>[]) || [issue, nextIssue];
  const store = (overrides.store as ReturnType<typeof memoryCheckpoint>) || memoryCheckpoint();
  const calls = {
    cursor: [] as Record<string, unknown>[],
    verify: [] as Record<string, unknown>[],
    git: [] as string[],
    reviewer: [] as Record<string, unknown>[],
    sleep: [] as number[],
    push: 0,
    gh: [] as string[][],
    order: [] as string[],
    issueReads: 0,
  };
  let branch = (overrides.branch as string) || "issue/120-persist-invoice-draft";
  let dirty = Boolean(overrides.dirty);
  let headSha = (overrides.headSha as string) || "abc1234567890abcdef1234567890abcdef12345";
  let remoteSha = (overrides.remoteSha as string | null) ?? null;
  const local = new Set<string>(["develop", branch]);

  const prNumber = (overrides.prNumber as number) || 140;
  let ciPolls = 0;
  let reviewCalls = 0;
  let ciFailures = 0;

  const git = {
    async inspect() {
      calls.git.push("inspect");
      return {
        ok: true,
        repo: "lagartoJuancho/controlpyme-ai",
        packageName: "controlpyme-ai",
        branch,
        detached: false,
        dirty,
        entries: dirty ? [" M docs/delivery-v2.md"] : [],
        mergeInProgress: false,
        rebaseInProgress: false,
      };
    },
    async fetch() {
      calls.git.push("fetch");
      return { ok: true };
    },
    async hasOriginDevelop() {
      return true;
    },
    async listBranches() {
      return {
        ok: true,
        local: [...local],
        remote: remoteSha ? [branch] : (overrides.remote as string[]) || [],
      };
    },
    async branchRelation(name: string) {
      calls.git.push(`branchRelation:${name}`);
      return { ok: true, relation: (overrides.relation as string) || "aligned" };
    },
    async applyBranchPlan(plan: { branch: string; action?: string }) {
      calls.git.push(`apply:${plan.action}`);
      branch = plan.branch;
      local.add(plan.branch);
      return { ok: true, branch: plan.branch };
    },
    async changedPaths() {
      return { ok: true, paths: (overrides.paths as string[]) || ["docs/delivery-v2.md"] };
    },
    async hasChangesVsBase() {
      return { ok: true, changed: overrides.hasChanges !== false };
    },
    async headSha() {
      calls.git.push("headSha");
      return { ok: true, sha: headSha };
    },
    async workingTreePaths() {
      calls.git.push("workingTreePaths");
      if (!dirty) return { ok: true, paths: [], dirty: false };
      return { ok: true, paths: ["docs/delivery-v2.md"], dirty: true };
    },
    async remoteBranchHead(name: string) {
      calls.git.push(`remoteHead:${name}`);
      return { ok: true, sha: remoteSha };
    },
    async isAncestor(ancestor: string, descendant: string) {
      calls.git.push(`ancestor:${ancestor}:${descendant}`);
      if (overrides.remoteNotAncestor) return { ok: true, isAncestor: false };
      return { ok: true, isAncestor: true };
    },
    async commitPaths({ paths }: { paths: string[] }) {
      calls.git.push(`commit:${paths.join(",")}`);
      calls.order.push("commit");
      dirty = false;
      headSha = "def1234567890abcdef1234567890abcdef12345";
      return { ok: true, sha: headSha };
    },
    async pushBranch(name: string) {
      calls.git.push(`push:${name}`);
      calls.order.push("push");
      calls.push += 1;
      remoteSha = headSha;
      return { ok: true };
    },
    async checkoutDevelopFastForward() {
      calls.git.push("checkoutDevelopFF");
      branch = "develop";
      return { ok: true, branch: "develop" };
    },
    async materializeDetachedWorktree(sha: string) {
      calls.git.push(`review-tree:${sha}`);
      if (overrides.materializeOk === false) {
        return { ok: false, message: "could not materialize the published SHA for review" };
      }
      return {
        ok: true,
        path: `/tmp/delivery-v2-review-${sha}`,
        sha,
        files: ["docs/delivery-v2.md"],
      };
    },
    async removeWorktree(path: string) {
      calls.git.push(`review-cleanup:${path}`);
      if (overrides.cleanupOk === false) {
        return { ok: false, message: "review worktree cleanup failed" };
      }
      return { ok: true };
    },
  };

  const github = {
    _ghCalls: calls.gh,
    async getIssue(number: number) {
      calls.issueReads += 1;
      const found = issues.find((candidate) => candidate.number === number) || null;
      if (!found) return { ok: true, issue: null };
      const snapshot = structuredClone(found);
      if (typeof overrides.mutateIssueRead === "function") {
        (overrides.mutateIssueRead as (issue: typeof snapshot, read: number) => void)(
          snapshot,
          calls.issueReads,
        );
      }
      return { ok: true, issue: snapshot };
    },
    async listOpenIssues() {
      return { ok: true, issues };
    },
    async listOpenPullRequestsForHead(head: string) {
      calls.git.push(`prs:${head}`);
      if (overrides.pullRequestOk === false) {
        return { ok: false, message: `could not list open pull requests for ${head}` };
      }
      const existing = (overrides.pullRequests as Array<Record<string, unknown>>) || [];
      return { ok: true, pullRequests: existing };
    },
    async createPullRequest(input: Record<string, unknown>) {
      calls.gh.push(["pr", "create", String(input.head)]);
      return { ok: true, number: prNumber, url: `https://github.com/x/y/pull/${prNumber}` };
    },
    async getPullRequest(number: number) {
      const head = (overrides.prHeadSha as string) || headSha;
      return {
        ok: true,
        pullRequest: {
          number,
          state: "OPEN",
          mergeable:
            overrides.mergeable === false
              ? "CONFLICTING"
              : overrides.mergeable === undefined
                ? "MERGEABLE"
                : overrides.mergeable,
          headRefOid: head,
          headRefName: branch,
          url: `https://github.com/x/y/pull/${number}`,
          isDraft: false,
          labels: [],
        },
      };
    },
    async getPullRequestChecks({ headSha: sha }: { headSha: string }) {
      ciPolls += 1;
      calls.gh.push(["pr", "checks", sha]);
      if (overrides.ciHeadMismatch) {
        return { ok: true, headSha: "0000000000000000000000000000000000000001", checkRuns: [] };
      }
      const mode = overrides.ciMode as string | undefined;
      if (mode === "pending" && ciPolls === 1) {
        return {
          ok: true,
          headSha: sha,
          checkRuns: [{ name: "cheap-ci", status: "in_progress", conclusion: "" }],
        };
      }
      if (mode === "failure") {
        ciFailures += 1;
        if (ciFailures === 1) {
          return {
            ok: true,
            headSha: sha,
            checkRuns: [{ name: "cheap-ci", status: "completed", conclusion: "failure" }],
          };
        }
      }
      if (mode === "infra") {
        return {
          ok: true,
          headSha: sha,
          checkRuns: [
            {
              name: "cheap-ci",
              status: "completed",
              conclusion: "failure",
              output: "billing budget spent",
            },
          ],
        };
      }
      return {
        ok: true,
        headSha: sha,
        checkRuns: [{ name: "cheap-ci", status: "completed", conclusion: "success" }],
      };
    },
    async squashMergePullRequest({
      prNumber: num,
      headSha: sha,
    }: {
      prNumber: number;
      headSha: string;
    }) {
      calls.gh.push(["pr", "merge", String(num), sha]);
      if (overrides.mergeShaOk === false) {
        return { ok: false, message: "GitHub did not confirm a squash merge SHA" };
      }
      return {
        ok: true,
        merged: true,
        mergeSha: (overrides.mergeSha as string) || "bbb2222222222222222222222222222222222222",
      };
    },
    async closeIssueIfOpen() {
      return { ok: true, closed: true };
    },
  };

  const deps = {
    preflight: async () => ({ ok: true, lines: ["delivery_local_preflight_ok"] }),
    git,
    github,
    cursor: async (input: Record<string, unknown>) => {
      calls.cursor.push(input);
      if (overrides.cursor) return (overrides.cursor as Function)(input, calls.cursor.length);
      return { exitCode: 0, timedOut: false, stdout: "done", stderr: "", durationMs: 3 };
    },
    reviewer: async (input: Record<string, unknown>) => {
      reviewCalls += 1;
      calls.reviewer.push(input);
      if (overrides.reviewer) return (overrides.reviewer as Function)(input, reviewCalls);
      return { ok: true, result: "APPROVE", findings: [] as string[] };
    },
    verify: async (input: Record<string, unknown>) => {
      calls.order.push("verify");
      calls.verify.push(input);
      if (overrides.verify) return (overrides.verify as Function)(input, calls.verify.length);
      return {
        ok: true,
        exitCode: 0,
        command: input.withPersistence ? "pnpm verify:local:persistence" : "pnpm verify:local",
        output: "verify_local_ok",
      };
    },
    mechanicalFix: overrides.mechanicalFix as (() => Promise<unknown>) | undefined,
    writeReviewArtifact: () => {},
    checkpoint: store,
    sleep: async (ms: number) => {
      calls.sleep.push(ms);
    },
    now: () => "2026-09-28T12:00:00.000Z",
    log: () => {},
    err: () => {},
  };

  return {
    deps,
    calls,
    store,
    issue,
    nextIssue,
    setHeadSha: (sha: string) => {
      headSha = sha;
    },
    setRemoteSha: (sha: string | null) => {
      remoteSha = sha;
    },
  };
}

function options(overrides: Record<string, unknown> = {}) {
  return {
    help: false,
    issue: 120,
    withPersistence: false,
    maxRemediations: 3,
    cursorTimeoutMs: 30_000,
    maxImplementationAttempts: 2,
    maxPushes: 3,
    pollIntervalMs: 30_000,
    ciTimeoutMs: 60_000,
    ...overrides,
  };
}

function localReadyCheckpoint(branch: string, extra: Record<string, unknown> = {}) {
  return {
    version: CHECKPOINT_VERSION,
    issueNumber: 120,
    issueTitle: "Persist invoice draft",
    branch,
    state: "LOCAL_READY",
    implementationAttempts: 1,
    remediationAttempts: 0,
    inflightRestarts: 0,
    pushCount: 0,
    cursorInFlight: false,
    phase: "implement",
    persistenceMode: "base",
    withPersistence: false,
    publishedHeadSha: null,
    localHeadSha: null,
    reviewedSha: null,
    prNumber: null,
    ci: null,
    reviewResult: null,
    reviewFindings: null,
    gates: null,
    mergeSha: null,
    nextIssueNumber: null,
    verification: {
      ok: true,
      sha: "abc1234567890abcdef1234567890abcdef12345",
      command: "pnpm verify:local",
      mode: "base",
    },
    doneArchived: false,
    timestamps: {
      startedAt: "2026-09-28T12:00:00.000Z",
      updatedAt: "2026-09-28T12:00:00.000Z",
      implementationStartedAt: "2026-09-28T12:00:00.000Z",
      verifyStartedAt: "2026-09-28T12:00:00.000Z",
      readyAt: "2026-09-28T12:00:00.000Z",
      publishedAt: null,
      ciStartedAt: null,
      ciCompletedAt: null,
      reviewedAt: null,
      mergedAt: null,
      doneAt: null,
    },
    lastFailure: null,
    blockedReason: null,
    blockedClass: null,
    ...extra,
  };
}

describe("delivery worker complete path (#101)", () => {
  it("runs LOCAL_READY through squash merge to NEXT_READY with existing PR", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const {
      deps,
      calls,
      store: st,
    } = deliveryHarness({
      store,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.exitCode).toBe(0);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.push).toBe(1);
    expect(calls.git).toContain("push:issue/120-persist-invoice-draft");
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "merge")).toBe(true);
    expect(st.history).toHaveLength(0);
    expect(st.read()?.state).toBe("NEXT_READY");
    expect(st.read()?.issueNumber).toBe(120);
    expect(st.read()?.mergeSha).toBe("bbb2222222222222222222222222222222222222");
    expect(st.read()?.mergeSha).not.toBe("abc1234567890abcdef1234567890abcdef12345");
    expect(st.read()?.doneArchived).not.toBe(true);
    expect(calls.gh.every((args) => !args.join(" ").includes("workflow run"))).toBe(true);
  });

  it("creates a PR when none exists at publish time", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({ store, branch, pullRequests: [] });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.gh.some((args) => args[1] === "create")).toBe(true);
  });

  it("blocks when remote moved unexpectedly", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        publishedHeadSha: "aaa1111111111111111111111111111111111111",
      }),
    );
    const h = deliveryHarness({
      store,
      branch,
      remoteSha: "bbb2222222222222222222222222222222222222",
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    h.setHeadSha("ccc3333333333333333333333333333333333333");
    const result = await runDeliveryWorker(options(), h.deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toMatch(/remote head/i);
    expect(h.calls.push).toBe(0);
  });

  it("blocks when push budget is exhausted", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch, { pushCount: 3 }));
    const { deps, calls } = deliveryHarness({ store, branch, pullRequests: [] });
    const result = await runDeliveryWorker(options({ maxPushes: 3 }), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toContain("push limit");
    expect(calls.push).toBe(0);
  });

  it("polls CI while pending without push side effects", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        publishedHeadSha: "abc1234567890abcdef1234567890abcdef12345",
        prNumber: 140,
        pushCount: 1,
        state: "WAIT_CI",
        ci: {
          sha: "abc1234567890abcdef1234567890abcdef12345",
          conclusion: "pending",
          rerunAttempted: false,
        },
      }),
    );
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      ciMode: "pending",
      headSha: "abc1234567890abcdef1234567890abcdef12345",
      remoteSha: "abc1234567890abcdef1234567890abcdef12345",
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.sleep).toContain(30_000);
    expect(calls.push).toBe(0);
  });

  it("remediates on CI code failure", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    let verifyCount = 0;
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      ciMode: "failure",
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      verify: () => {
        verifyCount += 1;
        return {
          ok: verifyCount > 1,
          exitCode: verifyCount > 1 ? 0 : 1,
          command: "pnpm verify:local",
          output: verifyCount > 1 ? "ok" : "assertion failed",
        };
      },
      cursor: (_input: unknown, index: number) =>
        index === 1
          ? { exitCode: 0, timedOut: false, stdout: "fix", stderr: "", durationMs: 1 }
          : { exitCode: 0, timedOut: false, stdout: "done", stderr: "", durationMs: 1 },
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.cursor.length).toBeGreaterThan(1);
    expect(calls.verify.length).toBeGreaterThan(1);
  });

  it("blocks on CI infrastructure failures", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      ciMode: "infra",
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toMatch(/infrastructure|billing/i);
    expect(calls.reviewer).toHaveLength(0);
  });

  it("handles reviewer decisions and invalidates stale review after republish", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store2 = memoryCheckpoint(localReadyCheckpoint(branch));
    const human = deliveryHarness({
      store: store2,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      reviewer: () => ({ ok: true, result: "HUMAN_REQUIRED", findings: ["needs Juan"] }),
    });
    const humanResult = await runDeliveryWorker(options(), human.deps);
    expect(humanResult.state).toBe("BLOCKED");

    const store3 = memoryCheckpoint(localReadyCheckpoint(branch));
    let reviews = 0;
    const changes = deliveryHarness({
      store: store3,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      reviewer: () => {
        reviews += 1;
        return reviews === 1
          ? { ok: true, result: "CHANGES_REQUIRED", findings: ["fix tests"] }
          : { ok: true, result: "APPROVE", findings: [] };
      },
      verify: (_i: unknown, n: number) => ({
        ok: n > 1,
        exitCode: n > 1 ? 0 : 1,
        command: "pnpm verify:local",
        output: "x",
      }),
      cursor: () => ({ exitCode: 0, timedOut: false, stdout: "fix", stderr: "", durationMs: 1 }),
    });
    const fixed = await runDeliveryWorker(options(), changes.deps);
    expect(fixed.state).toBe("NEXT_READY");
    expect(reviews).toBeGreaterThan(1);
  });

  it("invalidates a prior review when publish records a new HEAD", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "new2222222222222222222222222222222222222222";
    const state = {
      branch,
      pushCount: 0,
      prNumber: null,
      publishedHeadSha: null,
      localHeadSha: null,
      persistenceMode: "base",
      verification: {
        ok: true,
        sha,
        command: "pnpm verify:local",
        mode: "base",
      },
      reviewedSha: "old1111111111111111111111111111111111111111",
      reviewResult: "APPROVE",
      reviewFindings: ["ok"],
      ci: { sha: "old", conclusion: "success", rerunAttempted: false },
      timestamps: {},
    };
    const published = await publishLocalReady({
      state,
      issue: ready(),
      options: { maxPushes: 3 },
      deps: {
        now: () => "2026-09-28T12:00:00.000Z",
        git: {
          headSha: async () => ({ ok: true, sha }),
          workingTreePaths: async () => ({ ok: true, paths: [], dirty: false }),
          remoteBranchHead: async () => ({ ok: true, sha: null }),
          pushBranch: async () => ({ ok: true }),
        },
        github: {
          listOpenPullRequestsForHead: async () => ({
            ok: true,
            pullRequests: [{ number: 9, headRefName: branch, state: "OPEN" }],
          }),
        },
      },
    });
    expect(published.ok).toBe(true);
    expect(state.reviewResult).toBeNull();
    expect(state.reviewedSha).toBeNull();
    expect(state.publishedHeadSha).toBe(sha);
  });

  it("rejects merge when PR head changed or gates incomplete", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        state: "MERGING",
        publishedHeadSha: sha,
        reviewedSha: sha,
        reviewResult: "APPROVE",
        prNumber: 140,
        pushCount: 1,
        ci: { sha, conclusion: "success", rerunAttempted: false },
      }),
    );
    const mismatch = deliveryHarness({
      store,
      branch,
      prHeadSha: "1111111111111111111111111111111111111111",
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    expect((await runDeliveryWorker(options(), mismatch.deps)).summary).toMatch(/merge rejected/i);

    const store2 = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        state: "MERGING",
        publishedHeadSha: sha,
        reviewedSha: sha,
        reviewResult: "APPROVE",
        prNumber: 140,
        ci: { sha, conclusion: "pending", rerunAttempted: false },
      }),
    );
    const noCi = deliveryHarness({
      store: store2,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    expect((await runDeliveryWorker(options(), noCi.deps)).summary).toMatch(/CI is not success/i);
  });

  it("restarts idempotently from PUBLISHING/WAIT_CI/REVIEW/MERGING", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    for (const state of ["PUBLISHING", "WAIT_CI", "REVIEW", "MERGING"] as const) {
      const extra: Record<string, unknown> = {
        state,
        publishedHeadSha: sha,
        prNumber: 140,
        pushCount: 1,
        localHeadSha: sha,
      };
      if (state === "WAIT_CI" || state === "REVIEW" || state === "MERGING") {
        extra.ci = {
          sha,
          conclusion: state === "MERGING" ? "success" : "success",
          rerunAttempted: false,
        };
      }
      if (state === "REVIEW" || state === "MERGING") {
        extra.reviewedSha = sha;
        extra.reviewResult = "APPROVE";
      }
      const store = memoryCheckpoint(localReadyCheckpoint(branch, extra));
      const { deps, calls } = deliveryHarness({
        store,
        branch,
        headSha: sha,
        remoteSha: sha,
        pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      });
      const result = await runDeliveryWorker(options(), deps);
      expect(result.state).toBe("NEXT_READY");
      expect(calls.push).toBe(0);
    }
  });

  it("never allows gh workflow run through github helper", () => {
    expect(() => assertNoWorkflowRun(["workflow", "run"])).toThrow(/refusing gh workflow run/);
    const spawnImpl = () => ({
      status: 1,
      stdout: "",
      stderr: "nope",
      error: null,
    });
    const gh = createGithub({
      cwd: process.cwd(),
      repo: "lagartoJuancho/controlpyme-ai",
      projectNumber: 3,
      spawnImpl: spawnImpl as typeof import("node:child_process").spawnSync,
    });
    expect(() => {
      gh._ghCalls.push(["workflow", "run"]);
      assertNoWorkflowRun(["workflow", "run"]);
    }).toThrow();
  });

  it("keeps the completed checkpoint observable and archives it once when the next cycle starts", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const first = deliveryHarness({
      store,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const ready = await runDeliveryWorker(options(), first.deps);
    expect(ready.state).toBe("NEXT_READY");
    expect(store.history).toHaveLength(0);
    expect(store.read()?.issueNumber).toBe(120);
    expect(store.read()?.remediationAttempts).toBe(0);
    expect(store.read()?.mergeSha).toBe("bbb2222222222222222222222222222222222222");
    const merges = first.calls.gh.filter((args) => args[1] === "merge").length;

    const again = await runDeliveryWorker(options(), first.deps);
    expect(again.state).toBe("NEXT_READY");
    expect(store.history).toHaveLength(0);
    expect(first.calls.gh.filter((args) => args[1] === "merge").length).toBe(merges);

    const started = await runDeliveryWorker(options({ issue: 121 }), first.deps);
    expect(started.state).toBe("NEXT_READY");
    expect(store.history).toHaveLength(1);
    expect(store.archiveSuffix).toEqual(["done"]);
    expect(store.history[0]?.issueNumber).toBe(120);
    expect(store.history[0]?.state).toBe("NEXT_READY");
    expect(store.read()?.issueNumber).toBe(121);
    const initialized = store.snapshots.find(
      (state) => state.issueNumber === 121 && state.implementationAttempts === 0,
    );
    expect(initialized?.remediationAttempts).toBe(0);

    const repeated = await runDeliveryWorker(options({ issue: 121 }), first.deps);
    expect(repeated.state).toBe("NEXT_READY");
    expect(store.history).toHaveLength(1);
    expect(store.read()?.issueNumber).toBe(121);
  });

  it("restarts from DONE into NEXT_READY without merging again", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        state: "DONE",
        publishedHeadSha: sha,
        localHeadSha: sha,
        reviewedSha: sha,
        reviewResult: "APPROVE",
        prNumber: 140,
        mergeSha: "bbb2222222222222222222222222222222222222",
        ci: { sha, conclusion: "success", rerunAttempted: false },
      }),
    );
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.gh.some((args) => args[1] === "merge")).toBe(false);
    expect(store.history).toHaveLength(0);
    expect(store.read()?.mergeSha).toBe("bbb2222222222222222222222222222222222222");
    expect(store.read()?.nextIssueNumber).toBe(121);
  });

  it("refuses merge when local verification evidence is missing", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        state: "FINAL_GATES",
        verification: null,
        publishedHeadSha: sha,
        localHeadSha: sha,
        reviewedSha: sha,
        reviewResult: "APPROVE",
        prNumber: 140,
        pushCount: 1,
        ci: { sha, conclusion: "success", rerunAttempted: false },
      }),
    );
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      headSha: sha,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toMatch(/local-base-verify/);
    expect(store.read()?.mergeSha).toBeNull();
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "merge")).toBe(false);
  });

  it("accepts a local gate only when successful evidence matches the published SHA", () => {
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const missing = evaluateFinalGates({
      issue: ready(),
      state: {
        persistenceMode: "base",
        publishedHeadSha: sha,
        verification: null,
        ci: { conclusion: "success", sha },
        reviewResult: "APPROVE",
        reviewedSha: sha,
      },
    });
    expect(missing.ok).toBe(false);
    expect(missing.reason).toMatch(/local-base-verify/);

    const satisfied = evaluateFinalGates({
      issue: ready(),
      state: {
        persistenceMode: "base",
        publishedHeadSha: sha,
        verification: {
          ok: true,
          sha,
          command: "pnpm verify:local",
          mode: "base",
        },
        ci: { conclusion: "success", sha },
        reviewResult: "APPROVE",
        reviewedSha: sha,
      },
    });
    expect(satisfied.ok).toBe(true);
    expect(satisfied.gates?.satisfied).toContain("local-base-verify");
  });

  it("does not review unpublished local files", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.reviewer).toHaveLength(1);
    expect(calls.reviewer[0]?.reviewFiles).toEqual(["docs/delivery-v2.md"]);
    expect(calls.reviewer[0]?.reviewFiles).not.toContain("unpublished-local.txt");
    expect(String(calls.reviewer[0]?.reviewRoot)).toContain("delivery-v2-review-");
    expect(calls.git.some((entry) => entry.startsWith("review-cleanup:"))).toBe(true);
  });

  it("blocks review when the exact SHA cannot be materialized", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      materializeOk: false,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toMatch(/materialize|exact SHA/i);
    expect(calls.reviewer).toHaveLength(0);
    expect(store.read()?.reviewResult).not.toBe("APPROVE");
  });

  it("stores the GitHub merge commit SHA instead of the reviewed head", async () => {
    const head = "abc1234567890abcdef1234567890abcdef12345";
    const merge = "ccc3333333333333333333333333333333333333";
    let views = 0;
    const spawnImpl = () => {
      views += 1;
      if (views === 1) {
        return {
          status: 0,
          stdout: JSON.stringify({
            number: 9,
            state: "OPEN",
            mergeable: "MERGEABLE",
            headRefOid: head,
            headRefName: "issue/120-persist-invoice-draft",
            url: "https://github.com/lagartoJuancho/controlpyme-ai/pull/9",
            isDraft: false,
            labels: [],
            mergeCommit: null,
          }),
          stderr: "",
        };
      }
      if (views === 2) return { status: 0, stdout: "", stderr: "" };
      return {
        status: 0,
        stdout: JSON.stringify({
          number: 9,
          state: "MERGED",
          mergeable: "UNKNOWN",
          headRefOid: head,
          headRefName: "issue/120-persist-invoice-draft",
          url: "https://github.com/lagartoJuancho/controlpyme-ai/pull/9",
          isDraft: false,
          labels: [],
          mergeCommit: { oid: merge },
        }),
        stderr: "",
      };
    };
    const github = createGithub({
      cwd: process.cwd(),
      repo: "lagartoJuancho/controlpyme-ai",
      projectNumber: 3,
      spawnImpl: spawnImpl as typeof import("node:child_process").spawnSync,
    });
    const merged = await github.squashMergePullRequest({ prNumber: 9, headSha: head });
    expect(merged.ok).toBe(true);
    expect(merged.mergeSha).toBe(merge);
    expect(merged.mergeSha).not.toBe(head);
  });

  it("verifies the candidate commit before push when the tree starts dirty", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const initial = "abc1234567890abcdef1234567890abcdef12345";
    const committed = "def1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({ store, branch, dirty: true });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    const saved = store.read();
    expect(saved?.verification).toMatchObject({ ok: true, sha: committed, mode: "base" });
    expect(saved?.verification?.sha).not.toBe(initial);
    expect(saved?.publishedHeadSha).toBe(committed);
    const commitAt = calls.order.indexOf("commit");
    const verifyAt = calls.order.indexOf("verify");
    const pushAt = calls.order.indexOf("push");
    expect(commitAt).toBeGreaterThanOrEqual(0);
    expect(verifyAt).toBeGreaterThan(commitAt);
    expect(pushAt).toBeGreaterThan(verifyAt);
    expect(calls.push).toBe(1);
  });

  it("does not push or open a PR when verification of the candidate commit fails", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const committed = "def1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      dirty: true,
      verify: () => ({
        ok: false,
        exitCode: 1,
        command: "pnpm verify:local",
        output: "candidate commit is red",
      }),
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(calls.order).toContain("commit");
    expect(calls.order).toContain("verify");
    expect(calls.order).not.toContain("push");
    expect(calls.push).toBe(0);
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "create")).toBe(false);
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "merge")).toBe(false);
    const saved = store.read();
    expect(saved?.publishedHeadSha).toBeNull();
    expect(saved?.verification).toBeNull();
    expect(saved?.state).not.toBe("FINAL_GATES");
    expect(saved?.verification?.sha).not.toBe(committed);
  });

  it("blocks final gates when the active issue gains a needs label", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        state: "FINAL_GATES",
        publishedHeadSha: sha,
        localHeadSha: sha,
        reviewedSha: sha,
        reviewResult: "APPROVE",
        prNumber: 140,
        pushCount: 1,
        ci: { sha, conclusion: "success", rerunAttempted: false },
      }),
    );
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      headSha: sha,
      remoteSha: sha,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      mutateIssueRead: (issue, read) => {
        if (read >= 2) issue.labels = [...issue.labels, "needs:architecture-decision"];
      },
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toMatch(/needs:architecture-decision/);
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "merge")).toBe(false);
  });

  it("blocks merge when an open blocker appears after final gates", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const store = memoryCheckpoint(
      localReadyCheckpoint(branch, {
        state: "FINAL_GATES",
        publishedHeadSha: sha,
        localHeadSha: sha,
        reviewedSha: sha,
        reviewResult: "APPROVE",
        prNumber: 140,
        pushCount: 1,
        ci: { sha, conclusion: "success", rerunAttempted: false },
      }),
    );
    const { deps, calls } = deliveryHarness({
      store,
      branch,
      headSha: sha,
      remoteSha: sha,
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      mutateIssueRead: (issue, read) => {
        if (read >= 3) issue.openBlockers = [77];
      },
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toMatch(/blocked by #77/);
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "merge")).toBe(false);
    expect(calls.issueReads).toBeGreaterThanOrEqual(3);
  });

  it("revalidates the active issue before final gates and again before merge", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const store = memoryCheckpoint(localReadyCheckpoint(branch));
    const { deps, calls } = deliveryHarness({ store, branch });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.issueReads).toBeGreaterThanOrEqual(3);
    expect(calls.gh.some((args) => args[0] === "pr" && args[1] === "merge")).toBe(true);
  });

  it("merges only when GitHub reports MERGEABLE", async () => {
    expect(pullRequestMergeability({ mergeable: "MERGEABLE" }).ok).toBe(true);
    expect(pullRequestMergeability({ mergeable: "CONFLICTING" }).ok).toBe(false);
    expect(pullRequestMergeability({ mergeable: "UNKNOWN" }).ok).toBe(false);
    expect(pullRequestMergeability({}).ok).toBe(false);
    expect(pullRequestMergeability({ mergeable: null }).ok).toBe(false);
    expect(pullRequestMergeability({ mergeable: "mergeable-ish" }).ok).toBe(false);

    const branch = "issue/120-persist-invoice-draft";
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    const cases = ["MERGEABLE", "CONFLICTING", "UNKNOWN", null, ""] as const;
    for (const mergeable of cases) {
      const store = memoryCheckpoint(
        localReadyCheckpoint(branch, {
          state: "MERGING",
          publishedHeadSha: sha,
          localHeadSha: sha,
          reviewedSha: sha,
          reviewResult: "APPROVE",
          prNumber: 140,
          pushCount: 1,
          ci: { sha, conclusion: "success", rerunAttempted: false },
        }),
      );
      const { deps, calls } = deliveryHarness({
        store,
        branch,
        headSha: sha,
        remoteSha: sha,
        mergeable,
        pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
      });
      const result = await runDeliveryWorker(options(), deps);
      const merged = calls.gh.some((args) => args[0] === "pr" && args[1] === "merge");
      if (mergeable === "MERGEABLE") {
        expect(result.state).toBe("NEXT_READY");
        expect(merged).toBe(true);
      } else {
        expect(result.state).toBe("BLOCKED");
        expect(result.summary).toMatch(/not MERGEABLE/);
        expect(merged).toBe(false);
      }
    }
  });

  it("archives a completed cycle once even if archive is repeated", () => {
    const root = mkdtempSync(join(tmpdir(), "delivery-v2-archive-"));
    try {
      const checkpoint = createFileCheckpoint(root);
      const state = localReadyCheckpoint("issue/120-persist-invoice-draft", {
        state: "NEXT_READY",
        nextIssueNumber: 121,
        mergeSha: "bbb2222222222222222222222222222222222222",
      });
      checkpoint.save(state);
      const first = checkpoint.archive(state, { suffix: "done" });
      const second = checkpoint.archive(state, { suffix: "done" });
      expect(first.ok).toBe(true);
      expect(second.ok).toBe(true);
      expect(second.reused).toBe(true);
      expect(first.path).toBe(second.path);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
