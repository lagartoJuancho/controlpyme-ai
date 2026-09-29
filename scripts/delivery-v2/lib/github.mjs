import { spawnSync } from "node:child_process";
import { assertNoWorkflowRun } from "./ci.mjs";
import { redact } from "./redact.mjs";

const SAFE_NAME = /^[A-Za-z0-9_.-]+$/;
const SAFE_CURSOR = /^[A-Za-z0-9+/=_-]+$/;
const SAFE_SHA = /^[0-9a-f]{7,40}$/i;
const SAFE_BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

const ISSUE_SELECTION = `
  number
  title
  state
  labels(first: 50) { nodes { name } }
  projectItems(first: 10) {
    nodes {
      project { number }
      fieldValues(first: 30) {
        nodes {
          __typename
          ... on ProjectV2ItemFieldSingleSelectValue {
            name
            field { ... on ProjectV2FieldCommon { name } }
          }
        }
      }
    }
  }
`;

const ISSUE_QUERY = `query($owner:String!, $name:String!, $number:Int!) {
  repository(owner:$owner, name:$name) {
    issue(number:$number) {
      body
      ${ISSUE_SELECTION}
    }
  }
}`;

const LIST_QUERY = `query($owner:String!, $name:String!, $cursor:String) {
  repository(owner:$owner, name:$name) {
    issues(first: 50, after: $cursor, states: OPEN) {
      pageInfo { hasNextPage endCursor }
      nodes { ${ISSUE_SELECTION} }
    }
  }
}`;

function assertRepo(repo) {
  const [owner, name] = String(repo || "").split("/");
  if (!SAFE_NAME.test(owner || "") || !SAFE_NAME.test(name || "") || owner.includes("..")) {
    throw new Error("invalid GitHub repository");
  }
  return { owner, name };
}

function assertIssueNumber(number) {
  if (!Number.isInteger(number) || number < 1) throw new Error("invalid issue number");
  return number;
}

function assertBranch(branch) {
  if (
    typeof branch !== "string" ||
    !SAFE_BRANCH.test(branch) ||
    branch.includes("..") ||
    branch.startsWith("-")
  ) {
    throw new Error("invalid branch name");
  }
  return branch;
}

function assertSha(sha) {
  if (!SAFE_SHA.test(String(sha || ""))) throw new Error("invalid commit sha");
  return String(sha);
}

export function readProjectSelect(items, projectNumber, fieldName) {
  for (const item of items || []) {
    if (Number(item?.project?.number) !== Number(projectNumber)) continue;
    for (const value of item.fieldValues?.nodes || []) {
      if (value?.field?.name === fieldName && typeof value.name === "string") return value.name;
    }
  }
  return null;
}

export function normalizeIssue(node, projectNumber) {
  if (!node || !Number.isInteger(node.number)) return null;
  return {
    number: node.number,
    title: node.title || "",
    state: node.state || "",
    body: typeof node.body === "string" ? node.body : "",
    labels: (node.labels?.nodes || [])
      .map((label) => label?.name)
      .filter((name) => typeof name === "string"),
    projectStatus: readProjectSelect(node.projectItems?.nodes, projectNumber, "Status"),
    priority: readProjectSelect(node.projectItems?.nodes, projectNumber, "Priority"),
    openBlockers: [],
    dependencyState: "unknown",
  };
}

export function parseBlockedBy(payload) {
  if (!Array.isArray(payload)) return { ok: false, message: "unexpected blocked_by payload" };
  const openBlockers = [];
  for (const item of payload) {
    if (!item || !Number.isInteger(item.number)) {
      return { ok: false, message: "unexpected blocker shape" };
    }
    if (String(item.state || "").toLowerCase() !== "closed") openBlockers.push(item.number);
  }
  return { ok: true, openBlockers };
}

export function pullRequestMergeability(pullRequest) {
  const raw = pullRequest?.mergeable;
  if (typeof raw === "string" && raw.toUpperCase() === "MERGEABLE") return { ok: true };
  const shown = raw == null || raw === "" ? "missing" : String(raw);
  return { ok: false, message: `pull request is not MERGEABLE (${shown})` };
}

export function blockedByApiPath(repo, number) {
  const { owner, name } = assertRepo(repo);
  assertIssueNumber(number);
  return `repos/${owner}/${name}/issues/${number}/dependencies/blocked_by`;
}

function gh(cwd, args, spawnImpl) {
  assertNoWorkflowRun(args);
  const result = spawnImpl("gh", args, { cwd, encoding: "utf8" });
  return {
    status: result.status,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    error: result.error || null,
  };
}

function graphql(cwd, spawnImpl, args) {
  const result = gh(cwd, ["api", "graphql", ...args], spawnImpl);
  if (result.error || result.status !== 0) {
    return { ok: false, message: "GitHub GraphQL query failed" };
  }
  let payload;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    return { ok: false, message: "GitHub GraphQL query returned invalid JSON" };
  }
  if (payload.errors) return { ok: false, message: "GitHub GraphQL query failed" };
  return { ok: true, payload };
}

export function createGithub({
  cwd,
  repo,
  projectNumber,
  spawnImpl = spawnSync,
  maxPages = 4,
} = {}) {
  const { owner, name } = assertRepo(repo);
  const ghCalls = [];

  async function readBlockers(number) {
    const result = gh(cwd, ["api", blockedByApiPath(repo, number)], spawnImpl);
    if (result.error || result.status !== 0) {
      return { ok: false, message: `could not read blockers for #${number}` };
    }
    try {
      return parseBlockedBy(JSON.parse(result.stdout));
    } catch {
      return { ok: false, message: `could not read blockers for #${number}` };
    }
  }

  return {
    _ghCalls: ghCalls,
    async getIssue(number) {
      assertIssueNumber(number);
      const queried = graphql(cwd, spawnImpl, [
        "-f",
        `query=${ISSUE_QUERY}`,
        "-f",
        `owner=${owner}`,
        "-f",
        `name=${name}`,
        "-F",
        `number=${number}`,
      ]);
      if (!queried.ok) return queried;
      const node = queried.payload?.data?.repository?.issue;
      if (!node) return { ok: true, issue: null };
      const issue = normalizeIssue(node, projectNumber);
      const blockers = await readBlockers(number);
      if (!blockers.ok) return blockers;
      issue.openBlockers = blockers.openBlockers;
      issue.dependencyState = "known";
      return { ok: true, issue };
    },
    async listOpenPullRequestsForHead(branch) {
      assertBranch(branch);
      const args = [
        "pr",
        "list",
        "--repo",
        `${owner}/${name}`,
        "--head",
        branch,
        "--state",
        "open",
        "--limit",
        "20",
        "--json",
        "number,headRefName,state",
      ];
      ghCalls.push(args);
      const result = gh(cwd, args, spawnImpl);
      if (result.error || result.status !== 0) {
        return { ok: false, message: `could not list open pull requests for ${branch}` };
      }
      try {
        const payload = JSON.parse(result.stdout || "[]");
        if (!Array.isArray(payload)) {
          return { ok: false, message: `could not list open pull requests for ${branch}` };
        }
        const pullRequests = [];
        for (const item of payload) {
          if (!item || !Number.isInteger(item.number) || typeof item.headRefName !== "string") {
            return { ok: false, message: `could not list open pull requests for ${branch}` };
          }
          pullRequests.push({
            number: item.number,
            headRefName: item.headRefName,
            state: String(item.state || ""),
          });
        }
        return { ok: true, pullRequests };
      } catch {
        return { ok: false, message: `could not list open pull requests for ${branch}` };
      }
    },
    async createPullRequest({ head, base, title, body }) {
      assertBranch(head);
      if (base !== "develop") return { ok: false, message: "PR base must be develop" };
      if (typeof title !== "string" || !title.trim()) {
        return { ok: false, message: "PR title is required" };
      }
      if (typeof body !== "string" || !body.trim()) {
        return { ok: false, message: "PR body is required" };
      }
      const args = [
        "pr",
        "create",
        "--repo",
        `${owner}/${name}`,
        "--base",
        "develop",
        "--head",
        head,
        "--title",
        title,
        "--body",
        body,
      ];
      ghCalls.push(args);
      const result = gh(cwd, args, spawnImpl);
      if (result.error || result.status !== 0) {
        return { ok: false, message: redact(result.stderr || "could not create pull request") };
      }
      const url = String(result.stdout || "").trim();
      const match = url.match(/\/pull\/(\d+)\s*$/);
      if (!match) return { ok: false, message: "could not parse created pull request number" };
      return { ok: true, number: Number(match[1]), url };
    },
    async getPullRequest(prNumber) {
      assertIssueNumber(prNumber);
      const args = [
        "pr",
        "view",
        String(prNumber),
        "--repo",
        `${owner}/${name}`,
        "--json",
        "number,state,mergeable,headRefOid,headRefName,url,isDraft,labels,mergeCommit",
      ];
      ghCalls.push(args);
      const result = gh(cwd, args, spawnImpl);
      if (result.error || result.status !== 0) {
        return { ok: false, message: `could not view pull request #${prNumber}` };
      }
      try {
        const payload = JSON.parse(result.stdout || "{}");
        return {
          ok: true,
          pullRequest: {
            number: payload.number,
            state: payload.state,
            mergeable: payload.mergeable,
            headRefOid: payload.headRefOid,
            headRefName: payload.headRefName,
            mergeCommitOid:
              typeof payload.mergeCommit?.oid === "string" ? payload.mergeCommit.oid : null,
            url: payload.url,
            isDraft: Boolean(payload.isDraft),
            labels: (payload.labels || [])
              .map((label) => label?.name)
              .filter((name) => typeof name === "string"),
          },
        };
      } catch {
        return { ok: false, message: `could not view pull request #${prNumber}` };
      }
    },
    async getPullRequestChecks({ prNumber, headSha }) {
      assertIssueNumber(prNumber);
      assertSha(headSha);
      const view = await this.getPullRequest(prNumber);
      if (!view.ok) return view;
      if (view.pullRequest.headRefOid !== headSha) {
        return {
          ok: true,
          headSha: view.pullRequest.headRefOid,
          checkRuns: [],
          mismatch: true,
        };
      }
      const args = [
        "pr",
        "checks",
        String(prNumber),
        "--repo",
        `${owner}/${name}`,
        "--json",
        "name,state,bucket,completedAt,link",
      ];
      ghCalls.push(args);
      const result = gh(cwd, args, spawnImpl);
      if (result.error || result.status !== 0) {
        // Pending checks may exit non-zero; try parsing stdout anyway.
        if (!result.stdout) {
          return { ok: false, message: `could not read checks for PR #${prNumber}` };
        }
      }
      try {
        const payload = JSON.parse(result.stdout || "[]");
        if (!Array.isArray(payload)) {
          return { ok: false, message: `could not read checks for PR #${prNumber}` };
        }
        const checkRuns = payload.map((item) => {
          const bucket = String(item.bucket || "").toLowerCase();
          const state = String(item.state || "").toLowerCase();
          let status = "completed";
          let conclusion = "success";
          if (bucket === "pending" || state === "pending" || state === "in_progress") {
            status = "in_progress";
            conclusion = "";
          } else if (bucket === "fail" || state === "failure" || state === "failed") {
            conclusion = "failure";
          } else if (bucket === "skipping" || state === "skipping" || state === "skipped") {
            conclusion = "skipped";
          } else if (bucket === "pass" || state === "success" || state === "pass") {
            conclusion = "success";
          } else {
            conclusion = state || bucket || "unknown";
          }
          return {
            name: String(item.name || "check"),
            status,
            conclusion,
            output: String(item.link || ""),
          };
        });
        return { ok: true, headSha, checkRuns, mismatch: false };
      } catch {
        return { ok: false, message: `could not read checks for PR #${prNumber}` };
      }
    },
    async squashMergePullRequest({ prNumber, headSha }) {
      assertIssueNumber(prNumber);
      assertSha(headSha);
      const view = await this.getPullRequest(prNumber);
      if (!view.ok) return view;
      if (view.pullRequest.headRefOid !== headSha) {
        return {
          ok: false,
          message: `PR head ${view.pullRequest.headRefOid} does not match reviewed SHA ${headSha}`,
        };
      }
      const mergeable = pullRequestMergeability(view.pullRequest);
      if (!mergeable.ok) return { ok: false, message: mergeable.message };
      const args = [
        "pr",
        "merge",
        String(prNumber),
        "--repo",
        `${owner}/${name}`,
        "--squash",
        "--match-head-commit",
        headSha,
      ];
      ghCalls.push(args);
      const result = gh(cwd, args, spawnImpl);
      if (result.error || result.status !== 0) {
        return {
          ok: false,
          message: redact(result.stderr || `could not squash merge PR #${prNumber}`),
        };
      }
      const after = await this.getPullRequest(prNumber);
      if (!after.ok) return after;
      const merged = String(after.pullRequest.state || "").toUpperCase() === "MERGED";
      const mergeSha = after.pullRequest.mergeCommitOid;
      if (!merged || !mergeSha || !SAFE_SHA.test(mergeSha) || mergeSha === headSha) {
        return {
          ok: false,
          message: `GitHub did not confirm a squash merge SHA distinct from reviewed head ${headSha}`,
        };
      }
      return {
        ok: true,
        merged: true,
        mergeSha,
        pullRequest: after.pullRequest,
      };
    },
    async closeIssueIfOpen(number) {
      assertIssueNumber(number);
      const fetched = await this.getIssue(number);
      if (!fetched.ok) return fetched;
      if (!fetched.issue) return { ok: true, closed: false };
      if (String(fetched.issue.state).toUpperCase() === "CLOSED") {
        return { ok: true, closed: false, alreadyClosed: true };
      }
      const args = [
        "issue",
        "close",
        String(number),
        "--repo",
        `${owner}/${name}`,
        "--reason",
        "completed",
      ];
      ghCalls.push(args);
      const result = gh(cwd, args, spawnImpl);
      if (result.error || result.status !== 0) {
        return { ok: false, message: `could not close issue #${number}` };
      }
      return { ok: true, closed: true };
    },
    async listOpenIssues() {
      const issues = [];
      let cursor = null;
      for (let page = 0; page < maxPages; page += 1) {
        const args = ["-f", `query=${LIST_QUERY}`, "-f", `owner=${owner}`, "-f", `name=${name}`];
        if (cursor) {
          if (!SAFE_CURSOR.test(cursor))
            return { ok: false, message: "GitHub page cursor is invalid" };
          args.push("-f", `cursor=${cursor}`);
        }
        const queried = graphql(cwd, spawnImpl, args);
        if (!queried.ok) return queried;
        const connection = queried.payload?.data?.repository?.issues;
        if (!connection?.nodes || !connection.pageInfo) {
          return { ok: false, message: "GitHub issue list is incomplete" };
        }
        for (const node of connection.nodes) {
          const issue = normalizeIssue(node, projectNumber);
          if (!issue) return { ok: false, message: "GitHub issue list is incomplete" };
          issues.push(issue);
        }
        if (!connection.pageInfo.hasNextPage) {
          for (const issue of issues) {
            if (issue.projectStatus !== "Ready") {
              issue.dependencyState = "known";
              continue;
            }
            const blockers = await readBlockers(issue.number);
            if (!blockers.ok) return blockers;
            issue.openBlockers = blockers.openBlockers;
            issue.dependencyState = "known";
          }
          return { ok: true, issues };
        }
        cursor = connection.pageInfo.endCursor;
      }
      return { ok: false, message: "open issue list is incomplete; refusing to guess" };
    },
  };
}

export function redactGithubError(text) {
  return redact(text);
}
