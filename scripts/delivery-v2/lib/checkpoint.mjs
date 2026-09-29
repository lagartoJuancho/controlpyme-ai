import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isFailureClass } from "./agent-failure.mjs";
import {
  CHECKPOINT_DIR,
  CHECKPOINT_FILE,
  CHECKPOINT_VERSION,
  CI_CONCLUSIONS,
  REVIEW_RESULTS,
  STATES,
} from "./constants.mjs";
import { containsSecret, redact } from "./redact.mjs";

const PHASES = new Set(["implement", "remediate"]);

function isIso(value) {
  return value == null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

function isSha(value) {
  return value == null || /^[0-9a-f]{7,40}$/i.test(String(value));
}

function normalizeCi(value) {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const conclusion = String(value.conclusion || "unknown").toLowerCase();
  if (!CI_CONCLUSIONS.includes(conclusion)) return null;
  return {
    sha: isSha(value.sha) ? String(value.sha) : null,
    conclusion,
    summary: typeof value.summary === "string" ? value.summary : null,
    failed: Array.isArray(value.failed)
      ? value.failed.filter((item) => typeof item === "string").slice(0, 50)
      : [],
    observedAt: isIso(value.observedAt) ? value.observedAt : null,
    rerunAttempted: Boolean(value.rerunAttempted),
  };
}

function normalizeVerification(value) {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return undefined;
  if (value.ok !== true && value.ok !== false) return undefined;
  if (typeof value.sha !== "string" || !isSha(value.sha) || value.sha == null) return undefined;
  if (value.mode !== "base" && value.mode !== "persistence") return undefined;
  if (typeof value.command !== "string" || !value.command.trim()) return undefined;
  return {
    ok: value.ok,
    sha: value.sha,
    command: value.command,
    mode: value.mode,
  };
}

function normalizeGates(value) {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const required = Array.isArray(value.required)
    ? value.required.filter((item) => typeof item === "string")
    : [];
  const satisfied = Array.isArray(value.satisfied)
    ? value.satisfied.filter((item) => typeof item === "string")
    : [];
  const notes = Array.isArray(value.notes)
    ? value.notes.filter((item) => typeof item === "string")
    : [];
  return { required, satisfied, notes };
}

function normalizeTimestamps(stamps, version) {
  const base = {
    startedAt: stamps?.startedAt ?? null,
    updatedAt: stamps?.updatedAt ?? null,
    implementationStartedAt: stamps?.implementationStartedAt ?? null,
    verifyStartedAt: stamps?.verifyStartedAt ?? null,
    readyAt: stamps?.readyAt ?? null,
  };
  if (version >= 2) {
    return {
      ...base,
      publishedAt: stamps?.publishedAt ?? null,
      ciStartedAt: stamps?.ciStartedAt ?? null,
      ciCompletedAt: stamps?.ciCompletedAt ?? null,
      reviewedAt: stamps?.reviewedAt ?? null,
      mergedAt: stamps?.mergedAt ?? null,
      doneAt: stamps?.doneAt ?? null,
    };
  }
  return {
    ...base,
    publishedAt: null,
    ciStartedAt: null,
    ciCompletedAt: null,
    reviewedAt: null,
    mergedAt: null,
    doneAt: null,
  };
}

export function sanitizeCheckpoint(value) {
  return JSON.parse(redact(JSON.stringify(value)));
}

export function validateCheckpoint(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, message: "checkpoint is not an object" };
  }
  const version = value.version;
  if (version !== 1 && version !== 2) {
    return { ok: false, message: "unsupported checkpoint version" };
  }
  if (!Number.isInteger(value.issueNumber) || value.issueNumber < 1) {
    return { ok: false, message: "checkpoint issue number is invalid" };
  }
  if (typeof value.issueTitle !== "string" || !value.issueTitle.trim()) {
    return { ok: false, message: "checkpoint issue title is missing" };
  }
  if (typeof value.branch !== "string" || !value.branch || value.branch === "develop") {
    return { ok: false, message: "checkpoint branch is invalid" };
  }
  if (!STATES.includes(value.state) || value.state === "IDLE") {
    return { ok: false, message: "checkpoint state is invalid" };
  }
  for (const key of ["implementationAttempts", "remediationAttempts", "inflightRestarts"]) {
    if (!Number.isInteger(value[key]) || value[key] < 0) {
      return { ok: false, message: `checkpoint ${key} is invalid` };
    }
  }
  const pushCount = version === 2 ? value.pushCount : value.pushCount == null ? 0 : value.pushCount;
  if (!Number.isInteger(pushCount) || pushCount < 0) {
    return { ok: false, message: "checkpoint pushCount is invalid" };
  }
  if (typeof value.cursorInFlight !== "boolean") {
    return { ok: false, message: "checkpoint cursorInFlight is invalid" };
  }
  if (!PHASES.has(value.phase)) return { ok: false, message: "checkpoint phase is invalid" };
  if (value.persistenceMode !== "base" && value.persistenceMode !== "persistence") {
    return { ok: false, message: "checkpoint persistence mode is invalid" };
  }
  if (typeof value.withPersistence !== "boolean") {
    return { ok: false, message: "checkpoint withPersistence is invalid" };
  }

  const stamps = normalizeTimestamps(value.timestamps, version === 2 ? 2 : 1);
  for (const key of [
    "startedAt",
    "updatedAt",
    "implementationStartedAt",
    "verifyStartedAt",
    "readyAt",
    "publishedAt",
    "ciStartedAt",
    "ciCompletedAt",
    "reviewedAt",
    "mergedAt",
    "doneAt",
  ]) {
    if (!isIso(stamps[key])) {
      return { ok: false, message: `checkpoint timestamp ${key} is invalid` };
    }
  }

  if (!isSha(value.publishedHeadSha)) {
    return { ok: false, message: "checkpoint publishedHeadSha is invalid" };
  }
  if (!isSha(value.localHeadSha)) {
    return { ok: false, message: "checkpoint localHeadSha is invalid" };
  }
  if (!isSha(value.reviewedSha)) {
    return { ok: false, message: "checkpoint reviewedSha is invalid" };
  }
  if (!isSha(value.mergeSha)) {
    return { ok: false, message: "checkpoint mergeSha is invalid" };
  }
  if (value.prNumber != null && (!Number.isInteger(value.prNumber) || value.prNumber < 1)) {
    return { ok: false, message: "checkpoint prNumber is invalid" };
  }
  if (
    value.nextIssueNumber != null &&
    (!Number.isInteger(value.nextIssueNumber) || value.nextIssueNumber < 1)
  ) {
    return { ok: false, message: "checkpoint nextIssueNumber is invalid" };
  }
  if (value.reviewResult != null && !REVIEW_RESULTS.includes(value.reviewResult)) {
    return { ok: false, message: "checkpoint reviewResult is invalid" };
  }
  if (value.reviewFindings != null && !Array.isArray(value.reviewFindings)) {
    return { ok: false, message: "checkpoint reviewFindings is invalid" };
  }

  const ci = normalizeCi(value.ci);
  if (value.ci != null && ci == null) {
    return { ok: false, message: "checkpoint ci is invalid" };
  }
  const verification = normalizeVerification(value.verification);
  if (value.verification != null && verification == null) {
    return { ok: false, message: "checkpoint verification evidence is invalid" };
  }
  const gates = normalizeGates(value.gates);
  if (value.gates != null && gates == null) {
    return { ok: false, message: "checkpoint gates is invalid" };
  }

  if (value.lastFailure != null) {
    const failure = value.lastFailure;
    if (
      !failure ||
      typeof failure.command !== "string" ||
      typeof failure.summary !== "string" ||
      typeof failure.timedOut !== "boolean" ||
      !Number.isInteger(failure.exitCode)
    ) {
      return { ok: false, message: "checkpoint failure record is invalid" };
    }
  }
  if (value.blockedReason != null && typeof value.blockedReason !== "string") {
    return { ok: false, message: "checkpoint blocked reason is invalid" };
  }
  if (value.blockedClass != null && !isFailureClass(value.blockedClass)) {
    return { ok: false, message: "checkpoint blocked class is invalid" };
  }
  if (value.lastFailure?.class != null && !isFailureClass(value.lastFailure.class)) {
    return { ok: false, message: "checkpoint failure class is invalid" };
  }
  const serialized = JSON.stringify(value);
  if (containsSecret(serialized)) {
    return { ok: false, message: "checkpoint contains a secret-like value" };
  }

  const findings =
    value.reviewFindings == null
      ? null
      : value.reviewFindings
          .filter((item) => typeof item === "string")
          .map((item) => item.slice(0, 500))
          .slice(0, 50);

  return {
    ok: true,
    value: {
      version: CHECKPOINT_VERSION,
      issueNumber: value.issueNumber,
      issueTitle: value.issueTitle,
      branch: value.branch,
      state: value.state,
      implementationAttempts: value.implementationAttempts,
      remediationAttempts: value.remediationAttempts,
      inflightRestarts: value.inflightRestarts,
      pushCount,
      cursorInFlight: value.cursorInFlight,
      phase: value.phase,
      persistenceMode: value.persistenceMode,
      withPersistence: value.withPersistence,
      publishedHeadSha: value.publishedHeadSha ?? null,
      localHeadSha: value.localHeadSha ?? null,
      reviewedSha: value.reviewedSha ?? null,
      prNumber: value.prNumber ?? null,
      ci,
      verification,
      doneArchived: value.doneArchived === true,
      reviewResult: value.reviewResult ?? null,
      reviewFindings: findings,
      gates,
      mergeSha: value.mergeSha ?? null,
      nextIssueNumber: value.nextIssueNumber ?? null,
      timestamps: stamps,
      lastFailure: value.lastFailure
        ? {
            command: value.lastFailure.command,
            exitCode: value.lastFailure.exitCode,
            timedOut: value.lastFailure.timedOut,
            summary: value.lastFailure.summary,
            class: value.lastFailure.class ?? null,
          }
        : null,
      blockedReason: value.blockedReason ?? null,
      blockedClass: value.blockedClass ?? null,
    },
  };
}

function archivePath(historyDir, stamp, suffix, attempt = 1) {
  const base = `${stamp}-${suffix}${attempt > 1 ? `-${attempt}` : ""}.json`;
  return join(historyDir, base);
}

export function createFileCheckpoint(root) {
  const file = join(root, CHECKPOINT_FILE);
  return {
    load() {
      let raw;
      try {
        raw = readFileSync(file, "utf8");
      } catch (error) {
        if (error && error.code === "ENOENT") return { corrupt: false, value: null };
        return { corrupt: true, message: "checkpoint could not be read" };
      }
      if (containsSecret(raw)) {
        return { corrupt: true, message: "checkpoint contains a secret-like value" };
      }
      try {
        const validated = validateCheckpoint(JSON.parse(raw));
        if (!validated.ok) return { corrupt: true, message: validated.message };
        return { corrupt: false, value: validated.value };
      } catch {
        return { corrupt: true, message: "checkpoint JSON is invalid" };
      }
    },
    archive(value, { suffix = "blocked" } = {}) {
      const allowed = suffix === "blocked" || suffix === "done";
      if (!allowed) return { ok: false, message: "checkpoint archive suffix is invalid" };
      const historyDir = join(root, CHECKPOINT_DIR, "history");
      mkdirSync(historyDir, { recursive: true, mode: 0o700 });
      if (suffix === "done") {
        const issueNumber = value?.issueNumber;
        if (!Number.isInteger(issueNumber) || issueNumber < 1) {
          return { ok: false, message: "done checkpoint could not be archived" };
        }
        const dest = join(historyDir, `issue-${issueNumber}-done.json`);
        try {
          readFileSync(dest, "utf8");
          return { ok: true, path: dest, reused: true };
        } catch (error) {
          if (!error || error.code !== "ENOENT") {
            return { ok: false, message: "done checkpoint could not be archived" };
          }
        }
        const raw = `${JSON.stringify(sanitizeCheckpoint(value), null, 2)}\n`;
        if (containsSecret(raw)) {
          return { ok: false, message: "done checkpoint could not be archived" };
        }
        try {
          writeFileSync(dest, raw, { encoding: "utf8", mode: 0o600 });
        } catch {
          return { ok: false, message: "done checkpoint could not be archived" };
        }
        return { ok: true, path: dest, reused: false };
      }
      const stamp = String(value?.timestamps?.updatedAt || "unknown").replace(/[:.]/g, "-");
      let dest = archivePath(historyDir, stamp, suffix);
      for (let attempt = 2; attempt < 100; attempt += 1) {
        try {
          readFileSync(dest, "utf8");
          dest = archivePath(historyDir, stamp, suffix, attempt);
        } catch (error) {
          if (error && error.code === "ENOENT") break;
          return { ok: false, message: `${suffix} checkpoint could not be archived` };
        }
      }
      let raw;
      try {
        raw = readFileSync(file, "utf8");
      } catch (error) {
        if (!error || error.code !== "ENOENT") {
          return { ok: false, message: `${suffix} checkpoint could not be archived` };
        }
        raw = `${JSON.stringify(sanitizeCheckpoint(value), null, 2)}\n`;
      }
      if (containsSecret(raw)) {
        return { ok: false, message: `${suffix} checkpoint could not be archived` };
      }
      try {
        writeFileSync(dest, raw, { encoding: "utf8", mode: 0o600 });
      } catch {
        return { ok: false, message: `${suffix} checkpoint could not be archived` };
      }
      return { ok: true, path: dest };
    },
    clear() {
      try {
        unlinkSync(file);
        return { ok: true };
      } catch (error) {
        if (error && error.code === "ENOENT") return { ok: true };
        return { ok: false, message: "checkpoint could not be cleared" };
      }
    },
    save(value) {
      const sanitized = sanitizeCheckpoint(value);
      const validated = validateCheckpoint(sanitized);
      if (!validated.ok) {
        throw new Error(validated.message);
      }
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(validated.value, null, 2)}\n`, {
        encoding: "utf8",
        mode: 0o600,
      });
      renameSync(tmp, file);
    },
  };
}

export function checkpointDirectory() {
  return CHECKPOINT_DIR;
}
