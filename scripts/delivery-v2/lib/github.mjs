import { spawnSync } from "node:child_process";
import { redact } from "./redact.mjs";

const SAFE_NAME = /^[A-Za-z0-9_.-]+$/;
const SAFE_CURSOR = /^[A-Za-z0-9+/=_-]+$/;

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

export function blockedByApiPath(repo, number) {
  const { owner, name } = assertRepo(repo);
  assertIssueNumber(number);
  return `repos/${owner}/${name}/issues/${number}/dependencies/blocked_by`;
}

function gh(cwd, args, spawnImpl) {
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
      if (
        typeof branch !== "string" ||
        !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) ||
        branch.includes("..") ||
        branch.startsWith("-")
      ) {
        return { ok: false, message: "pull request head is invalid" };
      }
      const result = gh(
        cwd,
        [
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
        ],
        spawnImpl,
      );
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
