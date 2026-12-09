import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createFileCheckpoint,
  sanitizeCheckpoint,
  validateCheckpoint,
} from "../../scripts/delivery-v2/lib/checkpoint.mjs";
import { EXPECTED_REPO } from "../../scripts/delivery-v2/lib/constants.mjs";
import { buildCursorArgs, runCursor } from "../../scripts/delivery-v2/lib/cursor.mjs";
import { WorkerInterrupted, runDeliveryWorker } from "../../scripts/delivery-v2/lib/run-worker.mjs";
import { runPreflight } from "../../scripts/delivery-v2/preflight.mjs";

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
  return {
    states,
    history: [] as Record<string, unknown>[],
    load() {
      return { corrupt: false, value: value ? structuredClone(value) : null };
    },
    archive(next: Record<string, unknown>) {
      this.history.push(structuredClone(next));
      return { ok: true, path: ".delivery-v2/history/memory-blocked.json" };
    },
    clear() {
      value = null;
      return { ok: true };
    },
    save(next: Record<string, unknown>) {
      const validated = validateCheckpoint(sanitizeCheckpoint(next));
      if (!validated.ok) throw new Error(validated.message);
      value = validated.value;
      states.push(validated.value.state);
    },
    read() {
      return value ? structuredClone(value) : null;
    },
  };
}

function harness(overrides: Record<string, unknown> = {}) {
  const issue = ready((overrides.issue as Record<string, unknown>) || {});
  const nextIssue = ready({ number: 121, title: "Next task" });
  const issues = (overrides.issues as ReturnType<typeof ready>[]) || [issue, nextIssue];
  const store = (overrides.store as ReturnType<typeof memoryCheckpoint>) || memoryCheckpoint();
  const calls: {
    cursor: Array<Record<string, unknown>>;
    verify: Array<Record<string, unknown>>;
    git: string[];
  } = { cursor: [], verify: [], git: [] };
  const logs: string[] = [];
  let branch = (overrides.branch as string) || "issue/120-persist-invoice-draft";
  let dirty = Boolean(overrides.dirty);
  let headSha = "abc1234567890abcdef1234567890abcdef12345";
  let remoteSha: string | null = null;
  const local = new Set<string>(["develop", branch]);
  const git = {
    async inspect() {
      calls.git.push("inspect");
      return {
        ok: true,
        repo: EXPECTED_REPO,
        packageName: "controlpyme-ai",
        branch,
        detached: false,
        dirty,
        entries: dirty ? [" M README.md"] : [],
        mergeInProgress: false,
        rebaseInProgress: false,
      };
    },
    async fetch() {
      calls.git.push("fetch");
      return { ok: true };
    },
    async hasOriginDevelop() {
      calls.git.push("hasOriginDevelop");
      return true;
    },
    async listBranches() {
      calls.git.push("listBranches");
      return { ok: true, local: [...local], remote: (overrides.remote as string[]) || [] };
    },
    async branchRelation(name: string) {
      calls.git.push(`branchRelation:${name}`);
      if (overrides.relationOk === false) {
        return {
          ok: false,
          relation: "unknown",
          message: `branch ${name} relationship to origin/develop is unknown`,
        };
      }
      return { ok: true, relation: (overrides.relation as string) || "aligned" };
    },
    async applyBranchPlan(plan: { branch: string; action?: string }) {
      calls.git.push(`apply:${plan.action}`);
      branch = plan.branch;
      local.add(plan.branch);
      return { ok: true, branch: plan.branch };
    },
    async changedPaths() {
      calls.git.push("changedPaths");
      return { ok: true, paths: (overrides.paths as string[]) || ["docs/delivery-v2.md"] };
    },
    async hasChangesVsBase() {
      calls.git.push("hasChangesVsBase");
      return { ok: true, changed: overrides.hasChanges !== false };
    },
    async headSha() {
      return { ok: true, sha: headSha };
    },
    async workingTreePaths() {
      if (!dirty) return { ok: true, paths: [], dirty: false };
      return { ok: true, paths: ["docs/delivery-v2.md"], dirty: true };
    },
    async remoteBranchHead() {
      return { ok: true, sha: remoteSha };
    },
    async isAncestor() {
      return { ok: true, isAncestor: true };
    },
    async commitPaths() {
      dirty = false;
      headSha = "def1234567890abcdef1234567890abcdef12345";
      return { ok: true, sha: headSha };
    },
    async pushBranch(name: string) {
      calls.git.push(`push:${name}`);
      remoteSha = headSha;
      return { ok: true };
    },
    async checkoutDevelopFastForward() {
      branch = "develop";
      return { ok: true, branch: "develop" };
    },
    async materializeDetachedWorktree(sha: string) {
      calls.git.push(`review-tree:${sha}`);
      return {
        ok: true,
        path: `/tmp/delivery-v2-review-${sha}`,
        sha,
        files: ["docs/delivery-v2.md"],
      };
    },
    async removeWorktree(path: string) {
      calls.git.push(`review-cleanup:${path}`);
      return { ok: true };
    },
  };
  const deps = {
    preflight: async () => ({
      ok: overrides.preflightOk !== false,
      lines: ["delivery_local_preflight_ok"],
    }),
    git,
    github: {
      async getIssue(number: number) {
        calls.git.push(`issue:${number}`);
        return { ok: true, issue: issues.find((candidate) => candidate.number === number) || null };
      },
      async listOpenIssues() {
        calls.git.push("listOpenIssues");
        return { ok: true, issues };
      },
      async listOpenPullRequestsForHead(head: string) {
        calls.git.push(`prs:${head}`);
        return {
          ok: overrides.pullRequestOk !== false,
          message:
            overrides.pullRequestOk === false
              ? `could not list open pull requests for ${head}`
              : undefined,
          pullRequests: (overrides.pullRequests as Array<Record<string, unknown>>) || [],
        };
      },
      async createPullRequest() {
        return { ok: true, number: 140, url: "https://github.com/x/y/pull/140" };
      },
      async getPullRequest() {
        return {
          ok: true,
          pullRequest: {
            number: 140,
            state: "OPEN",
            mergeable: "MERGEABLE",
            headRefOid: headSha,
            headRefName: branch,
            url: "https://github.com/x/y/pull/140",
            isDraft: false,
            labels: [],
          },
        };
      },
      async getPullRequestChecks({ headSha: sha }: { headSha: string }) {
        return {
          ok: true,
          headSha: sha,
          checkRuns: [{ name: "cheap-ci", status: "completed", conclusion: "success" }],
        };
      },
      async squashMergePullRequest({ headSha: sha }: { headSha: string }) {
        calls.git.push(`merge:${sha}`);
        return {
          ok: true,
          merged: true,
          mergeSha: "bbb2222222222222222222222222222222222222",
        };
      },
      async closeIssueIfOpen() {
        return { ok: true, closed: true };
      },
    },
    reviewer: async () => ({ ok: true, result: "APPROVE", findings: [] }),
    sleep: async () => {},
    writeReviewArtifact: () => {},
    cursor: async (input: Record<string, unknown>) => {
      calls.cursor.push(input);
      if (overrides.cursor)
        return (overrides.cursor as (input: Record<string, unknown>, index: number) => unknown)(
          input,
          calls.cursor.length,
        );
      return { exitCode: 0, timedOut: false, stdout: "done", stderr: "", durationMs: 5 };
    },
    verify: async (input: Record<string, unknown>) => {
      calls.verify.push(input);
      if (overrides.verify)
        return (overrides.verify as (input: Record<string, unknown>, index: number) => unknown)(
          input,
          calls.verify.length,
        );
      return {
        ok: true,
        exitCode: 0,
        command: input.withPersistence ? "pnpm verify:local:persistence" : "pnpm verify:local",
        output: "verify_local_ok",
      };
    },
    checkpoint: store,
    now: () => "2026-09-28T12:00:00.000Z",
    log: (message: string) => logs.push(message),
    err: (message: string) => logs.push(message),
  };
  return { deps, calls, store, logs, issue };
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

describe("delivery worker loop", () => {
  it("moves IDLE through LOCAL_READY to NEXT_READY with publish and merge", async () => {
    const { deps, calls, store } = harness();
    const result = await runDeliveryWorker(options(), deps);
    expect(result.exitCode).toBe(0);
    expect(result.state).toBe("NEXT_READY");
    expect(store.states[0]).toBe("IMPLEMENTING");
    expect(store.states).toContain("LOCAL_VERIFY");
    expect(store.states).toContain("LOCAL_READY");
    expect(calls.cursor).toHaveLength(1);
    expect(calls.verify).toHaveLength(1);
    expect(calls.git.some((entry) => entry.startsWith("push:"))).toBe(true);
    expect(String(calls.cursor[0].prompt)).toContain("Do not push.");
  });

  it("stops when preflight fails or the working tree is dirty", async () => {
    const failed = harness({ preflightOk: false });
    const preflight = await runDeliveryWorker(options(), failed.deps);
    expect(preflight.exitCode).toBe(1);
    expect(preflight.state).toBe("IDLE");
    expect(failed.calls.cursor).toHaveLength(0);
    expect(failed.calls.git).not.toContain("fetch");

    const dirty = harness({ dirty: true });
    const stopped = await runDeliveryWorker(options(), dirty.deps);
    expect(stopped.exitCode).toBe(1);
    expect(stopped.summary).toMatch(/working tree/i);
    expect(dirty.calls.cursor).toHaveLength(0);
    expect(dirty.store.read()).toBeNull();
  });

  it("rejects needs labels before cursor starts", async () => {
    const { deps, calls } = harness({
      issue: ready({ labels: ["type:feature", "needs:product-decision"] }),
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.exitCode).toBe(1);
    expect(result.summary).toContain("needs:product-decision");
    expect(calls.cursor).toHaveLength(0);
  });

  it("remediates a failed local verify and then reaches LOCAL_READY", async () => {
    const { deps, calls, store } = harness({
      verify: (_input: unknown, index: number) => ({
        ok: index > 1,
        exitCode: index > 1 ? 0 : 1,
        command: "pnpm verify:local",
        output: index > 1 ? "verify_local_ok" : "assertion failed",
      }),
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.cursor.map((call) => call.kind)).toEqual(["implement", "remediate"]);
    expect(calls.verify).toHaveLength(2);
    expect(String(calls.cursor[1].prompt)).toContain("pnpm verify:local");
    expect(String(calls.cursor[1].prompt)).toContain("Do not push.");
    expect(store.read()?.remediationAttempts).toBe(1);
  });

  it("blocks after three failed remediations", async () => {
    const { deps, calls, store } = harness({
      verify: () => ({ ok: false, exitCode: 1, command: "pnpm verify:local", output: "still red" }),
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.exitCode).toBe(1);
    expect(result.state).toBe("BLOCKED");
    expect(calls.cursor).toHaveLength(4);
    expect(calls.verify).toHaveLength(4);
    expect(store.read()?.remediationAttempts).toBe(3);

    const again = await runDeliveryWorker(options(), deps);
    expect(again.state).toBe("BLOCKED");
    expect(calls.cursor).toHaveLength(4);
  });

  it("resumes an interrupted cursor from the checkpoint", async () => {
    const store = memoryCheckpoint();
    let interrupted = false;
    const first = harness({
      store,
      cursor: () => {
        if (!interrupted) {
          interrupted = true;
          throw new WorkerInterrupted();
        }
        return { exitCode: 0, timedOut: false, stdout: "done", stderr: "", durationMs: 4 };
      },
    });
    await expect(runDeliveryWorker(options(), first.deps)).rejects.toBeInstanceOf(
      WorkerInterrupted,
    );
    expect(store.read()?.cursorInFlight).toBe(true);
    expect(store.read()?.state).toBe("IMPLEMENTING");

    const second = harness({
      store,
      branch: store.read()?.branch,
      cursor: () => ({ exitCode: 0, timedOut: false, stdout: "done", stderr: "", durationMs: 4 }),
    });
    const result = await runDeliveryWorker(options(), second.deps);
    expect(result.state).toBe("NEXT_READY");
    expect(store.read()?.state).toBe("NEXT_READY");
    expect(store.read()?.cursorInFlight).toBe(false);
    expect(store.read()?.issueNumber).toBe(120);
  });

  it("runs persistence verification when requested or detected", async () => {
    const forced = harness();
    const forcedResult = await runDeliveryWorker(options({ withPersistence: true }), forced.deps);
    expect(forcedResult.state).toBe("NEXT_READY");
    expect(forced.calls.verify[0].withPersistence).toBe(true);
    const detected = harness({ paths: ["packages/persistence/src/client.ts"] });
    await runDeliveryWorker(options(), detected.deps);
    expect(detected.calls.verify[0].withPersistence).toBe(true);
  });

  it("does not become LOCAL_READY after cursor failures or timeouts", async () => {
    const token = ["ghp", "abcdefghijklmnop"].join("_");
    const errors = harness({
      cursor: (_input: unknown, index: number) => ({
        exitCode: 1,
        timedOut: index === 1,
        stdout: `leaked ${token}`,
        stderr: "",
        durationMs: 3,
      }),
    });
    const result = await runDeliveryWorker(options(), errors.deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).not.toContain(token);
    expect(errors.logs.join("\n")).not.toContain(token);
    expect(JSON.stringify(errors.store.read())).not.toContain(token);
    expect(JSON.stringify(errors.store.read())).toContain("[REDACTED]");
    expect(errors.calls.git).not.toContain("push");
    expect(String(errors.calls.cursor.at(-1)?.prompt)).not.toContain(token);
    expect(String(errors.calls.cursor[1]?.prompt)).toContain("[REDACTED]");
  });

  it("does not choose among ambiguous Ready issues", async () => {
    const { deps, calls } = harness({
      issues: [ready({ number: 12, priority: "P1" }), ready({ number: 13, priority: "P1" })],
    });
    const result = await runDeliveryWorker(options({ issue: null }), deps);
    expect(result.exitCode).toBe(1);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toContain("#12");
    expect(result.summary).toContain("#13");
    expect(calls.cursor).toHaveLength(0);
  });
});

describe("cursor timeout and checkpoint file", () => {
  it("spawns agent in print mode without a shell", async () => {
    const issueText = "Acceptance criteria\n$(rm -rf /); cat `secret` && gh pr create\n";
    const workspace = "/Users/jdalvarez/Documents/ControlPymeAI";
    const args = buildCursorArgs(workspace, issueText);
    expect(args.slice(0, 4)).toEqual(["-p", "--output-format", "text", "--trust"]);
    expect(args[args.indexOf("--workspace") + 1]).toBe(workspace);
    expect(args.at(-1)).toBe(issueText);
    expect(args).not.toContain("--force");
    expect(args).not.toContain("-f");
    expect(args).not.toContain("--yolo");

    const root = mkdtempSync(join(tmpdir(), "delivery-agent-args-"));
    const seen: { command?: string; args?: string[] } = {};
    try {
      const child = new EventEmitter() as EventEmitter & {
        stdout: EventEmitter;
        stderr: EventEmitter;
        kill: () => void;
      };
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = () => {};
      const pending = runCursor({
        cwd: root,
        prompt: issueText,
        timeoutMs: 5_000,
        spawnImpl: (command: string, commandArgs: string[]) => {
          seen.command = command;
          seen.args = commandArgs;
          queueMicrotask(() => child.emit("exit", 0, null));
          return child;
        },
      });
      await pending;
      expect(seen.command).toBe("agent");
      expect(seen.args?.[0]).toBe("-p");
      expect(seen.args).toContain("--trust");
      expect(seen.args).toContain("--output-format");
      expect(seen.args?.[seen.args.indexOf("--output-format") + 1]).toBe("text");
      expect(seen.args?.[seen.args.indexOf("--workspace") + 1]).toBe(root);
      expect(seen.args).not.toContain("--yolo");
      expect(seen.args).not.toContain("--force");
      expect(seen.args).not.toContain("-f");
      expect(seen.args?.at(-1)).toBe(issueText);
      expect(seen.args?.some((arg) => arg === "sh" || arg === "bash")).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("stops a hung agent at the timeout", async () => {
    const root = mkdtempSync(join(tmpdir(), "delivery-worker-"));
    try {
      const child = new EventEmitter() as EventEmitter & {
        stdout: EventEmitter;
        stderr: EventEmitter;
        kill: (signal: string) => void;
        killed?: string;
      };
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = (signal: string) => {
        child.killed = signal;
        child.emit("exit", null, signal);
      };
      const result = await runCursor({
        cwd: root,
        prompt: "Implement the issue. Do not push.",
        timeoutMs: 20,
        spawnImpl: () => child,
      });
      expect(result.timedOut).toBe(true);
      expect(child.killed).toBe("SIGTERM");
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a checkpoint file that contains a secret", () => {
    const root = mkdtempSync(join(tmpdir(), "delivery-checkpoint-"));
    try {
      const checkpoint = createFileCheckpoint(root);
      checkpoint.save({
        version: 2,
        issueNumber: 120,
        issueTitle: "Persist invoice draft",
        branch: "issue/120-persist-invoice-draft",
        state: "LOCAL_VERIFY",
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
        timestamps: {
          startedAt: "2026-09-28T12:00:00.000Z",
          updatedAt: "2026-09-28T12:00:00.000Z",
          implementationStartedAt: "2026-09-28T12:00:00.000Z",
          verifyStartedAt: "2026-09-28T12:00:00.000Z",
          readyAt: null,
          publishedAt: null,
          ciStartedAt: null,
          ciCompletedAt: null,
          reviewedAt: null,
          mergedAt: null,
          doneAt: null,
        },
        lastFailure: {
          command: "pnpm verify:local",
          exitCode: 1,
          timedOut: false,
          summary: `token ${["ghp", "abcdefghijklmnop"].join("_")}`,
        },
        blockedReason: null,
        blockedClass: null,
      });
      const token = ["ghp", "abcdefghijklmnop"].join("_");
      expect(JSON.stringify(checkpoint.load().value)).not.toContain(token);
      expect(JSON.stringify(checkpoint.load().value)).toContain("[REDACTED]");
      writeFileSync(join(root, ".delivery-v2/checkpoint.json"), `{"token":"${token}"}`);
      const poisoned = checkpoint.load();
      expect(poisoned.corrupt).toBe(true);
      expect(JSON.stringify(poisoned)).not.toContain(token);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("archives an infrastructure block without deleting the diagnosis", () => {
    const root = mkdtempSync(join(tmpdir(), "delivery-archive-"));
    try {
      const checkpoint = createFileCheckpoint(root);
      const blocked = {
        version: 1,
        issueNumber: 76,
        issueTitle: "EP-14-006 — Audit contracts",
        branch: "issue/76-audit-contracts",
        state: "BLOCKED",
        implementationAttempts: 1,
        remediationAttempts: 3,
        inflightRestarts: 0,
        cursorInFlight: false,
        phase: "remediate",
        persistenceMode: "base",
        withPersistence: false,
        timestamps: {
          startedAt: "2026-09-28T15:02:49.789Z",
          updatedAt: "2026-09-28T15:02:53.756Z",
          implementationStartedAt: "2026-09-28T15:02:49.793Z",
          verifyStartedAt: null,
          readyAt: null,
        },
        lastFailure: {
          command: "agent",
          exitCode: 1,
          timedOut: false,
          summary: "Workspace Trust Required",
        },
        blockedReason: "remediation limit of 3 reached after agent",
        blockedClass: "infrastructure",
      };
      checkpoint.save(blocked);
      const archived = checkpoint.archive(blocked);
      expect(archived.ok).toBe(true);
      if (archived.ok) {
        expect(readFileSync(archived.path, "utf8")).toContain("Workspace Trust Required");
      }
      expect(readFileSync(join(root, ".delivery-v2/checkpoint.json"), "utf8")).toContain(
        'remediationAttempts": 3',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("pilot failure classification", () => {
  it("blocks workspace trust immediately and does not remediate", async () => {
    const { deps, calls, store } = harness({
      cursor: () => ({
        exitCode: 1,
        timedOut: false,
        stdout: "",
        stderr: "Workspace Trust Required\nPass --trust, --yolo, or -f",
        durationMs: 4,
      }),
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toContain("failureClass: infrastructure");
    expect(calls.cursor).toHaveLength(1);
    expect(store.read()?.remediationAttempts).toBe(0);
    expect(store.read()?.blockedClass).toBe("infrastructure");
  });

  it("starts a fresh run after archiving an infrastructure block", async () => {
    const store = memoryCheckpoint({
      version: 1,
      issueNumber: 120,
      issueTitle: "Persist invoice draft",
      branch: "issue/120-persist-invoice-draft",
      state: "BLOCKED",
      implementationAttempts: 1,
      remediationAttempts: 3,
      inflightRestarts: 0,
      cursorInFlight: false,
      phase: "remediate",
      persistenceMode: "base",
      withPersistence: false,
      timestamps: {
        startedAt: "2026-09-28T15:02:49.789Z",
        updatedAt: "2026-09-28T15:02:53.756Z",
        implementationStartedAt: "2026-09-28T15:02:49.793Z",
        verifyStartedAt: null,
        readyAt: null,
      },
      lastFailure: {
        command: "agent",
        exitCode: 1,
        timedOut: false,
        summary: "Workspace Trust Required",
      },
      blockedReason: "remediation limit of 3 reached after agent",
    });
    const { deps, calls } = harness({ store });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(store.history).toHaveLength(1);
    expect(store.history[0]?.issueNumber).toBe(120);
    expect(store.history[0]?.state).toBe("BLOCKED");
    expect(store.history[0]?.remediationAttempts).toBe(3);
    expect((store.history[0]?.lastFailure as { summary?: string }).summary).toContain(
      "Workspace Trust Required",
    );
    expect(store.read()?.issueNumber).toBe(120);
    expect(store.read()?.state).toBe("NEXT_READY");
    expect(store.read()?.remediationAttempts).toBe(0);
    expect(store.read()?.implementationAttempts).toBe(1);
    expect(calls.cursor).toHaveLength(1);
  });

  it("does not run the agent on the diverged #76 branch with open PR #77", async () => {
    const branch = "issue/76-audit-contracts";
    const { deps, calls, logs } = harness({
      issue: ready({
        number: 76,
        title: "EP-14-006 — Audit contracts, correlation y semantic snapshot foundation",
      }),
      branch,
      relation: "diverged",
      pullRequests: [{ number: 77, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options({ issue: 76 }), deps);
    expect(result.state).toBe("BLOCKED");
    expect(result.summary).toContain("diverged");
    expect(result.summary).toContain("#77");
    expect(calls.cursor).toHaveLength(0);
    expect(calls.git.some((entry) => entry.startsWith("apply:"))).toBe(false);
    expect(logs.join("\n")).not.toContain("fast-forward");
  });

  it("fast-forwards a branch that is behind develop before invoking the agent", async () => {
    const branch = "issue/120-persist-invoice-draft";
    const { deps, calls, logs } = harness({
      branch,
      relation: "behind",
      pullRequests: [{ number: 140, headRefName: branch, state: "OPEN" }],
    });
    const result = await runDeliveryWorker(options(), deps);
    expect(result.state).toBe("NEXT_READY");
    expect(calls.git).toContain("apply:fast-forward");
    expect(logs.join("\n")).toContain("open PR #140");
    expect(calls.cursor).toHaveLength(1);
    expect(String(calls.cursor[0].prompt)).not.toContain("--yolo");
  });
});

describe("preflight contract", () => {
  it("fails closed when agent is missing", () => {
    const spawn = (command: string) => {
      if (command === "agent")
        return { status: 1, error: new Error("missing"), stdout: "", stderr: "" };
      if (command === "pnpm") return { status: 0, stdout: "11.22.0\n", stderr: "" };
      return { status: 0, stdout: "ok\n", stderr: "" };
    };
    const result = runPreflight(spawn, { node: "24.4.0" });
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toContain("MISSING agent --version");
    expect(result.lines.join("\n")).toContain("Cursor Agent CLI");
    expect(result.lines.join("\n")).not.toContain("cursor-agent");
    expect(result.lines.join("\n")).not.toContain("delivery_local_preflight_ok");
  });

  it("fails when workspace trust or authentication is not ready", () => {
    const cwd = process.cwd();
    const spawn = (command: string, args: string[] = []) => {
      if (command === "agent" && args[0] === "--help") {
        return { status: 0, stdout: "--trust  Run everything\n", stderr: "" };
      }
      if (command === "agent" && args[0] === "status") {
        return { status: 1, stdout: "Not logged in\n", stderr: "" };
      }
      if (command === "git" && args[0] === "rev-parse") {
        return { status: 0, stdout: `${cwd}\n`, stderr: "" };
      }
      if (command === "pnpm") return { status: 0, stdout: "11.22.0\n", stderr: "" };
      return { status: 0, stdout: "ok\n", stderr: "" };
    };
    const result = runPreflight(spawn, { node: "24.4.0" }, { cwd, env: {} });
    expect(result.ok).toBe(false);
    expect(result.lines.join("\n")).toContain("INVALID agent auth");
    expect(result.lines.join("\n")).toContain("INVALID agent trust");
    expect(result.lines.join("\n")).not.toContain("delivery_local_preflight_ok");
  });

  it("accepts login, --trust, and the repository root without starting an issue", () => {
    const cwd = process.cwd();
    const commands: string[] = [];
    const spawn = (command: string, args: string[] = []) => {
      commands.push(`${command} ${args.join(" ")}`);
      if (command === "agent" && args[0] === "--help") {
        return {
          status: 0,
          stdout: "--trust                      Trust the current workspace without prompting\n",
          stderr: "",
        };
      }
      if (command === "agent" && args[0] === "status") {
        return { status: 0, stdout: "Logged in\n", stderr: "" };
      }
      if (command === "git" && args[0] === "rev-parse") {
        return { status: 0, stdout: `${cwd}\n`, stderr: "" };
      }
      if (command === "pnpm") return { status: 0, stdout: "11.22.0\n", stderr: "" };
      return { status: 0, stdout: "ok\n", stderr: "" };
    };
    const result = runPreflight(spawn, { node: "24.4.0" }, { cwd, env: {} });
    expect(result.ok).toBe(true);
    expect(result.lines.join("\n")).toContain(
      "OK agent trust: --trust trusts the current workspace without prompting",
    );
    expect(commands.join("\n")).not.toContain("--issue");
    expect(commands.join("\n")).not.toContain("agent -p");
    expect(commands.join("\n")).not.toContain("--print");
  });
});
