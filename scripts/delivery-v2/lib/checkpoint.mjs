import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isFailureClass } from "./agent-failure.mjs";
import { CHECKPOINT_DIR, CHECKPOINT_FILE, STATES } from "./constants.mjs";
import { containsSecret, redact } from "./redact.mjs";

const PHASES = new Set(["implement", "remediate"]);

function isIso(value) {
  return value == null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

export function sanitizeCheckpoint(value) {
  return JSON.parse(redact(JSON.stringify(value)));
}

export function validateCheckpoint(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, message: "checkpoint is not an object" };
  }
  if (value.version !== 1) return { ok: false, message: "unsupported checkpoint version" };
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
  const stamps = value.timestamps;
  if (!stamps || typeof stamps !== "object") {
    return { ok: false, message: "checkpoint timestamps are missing" };
  }
  for (const key of [
    "startedAt",
    "updatedAt",
    "implementationStartedAt",
    "verifyStartedAt",
    "readyAt",
  ]) {
    if (!isIso(stamps[key]))
      return { ok: false, message: `checkpoint timestamp ${key} is invalid` };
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
  return {
    ok: true,
    value: {
      version: 1,
      issueNumber: value.issueNumber,
      issueTitle: value.issueTitle,
      branch: value.branch,
      state: value.state,
      implementationAttempts: value.implementationAttempts,
      remediationAttempts: value.remediationAttempts,
      inflightRestarts: value.inflightRestarts,
      cursorInFlight: value.cursorInFlight,
      phase: value.phase,
      persistenceMode: value.persistenceMode,
      withPersistence: value.withPersistence,
      timestamps: {
        startedAt: stamps.startedAt,
        updatedAt: stamps.updatedAt,
        implementationStartedAt: stamps.implementationStartedAt ?? null,
        verifyStartedAt: stamps.verifyStartedAt ?? null,
        readyAt: stamps.readyAt ?? null,
      },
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
    archive(value) {
      const historyDir = join(root, CHECKPOINT_DIR, "history");
      mkdirSync(historyDir, { recursive: true, mode: 0o700 });
      const stamp = String(value?.timestamps?.updatedAt || "unknown").replace(/[:.]/g, "-");
      let dest = join(historyDir, `${stamp}-blocked.json`);
      for (let attempt = 2; attempt < 100; attempt += 1) {
        try {
          readFileSync(dest, "utf8");
          dest = join(historyDir, `${stamp}-blocked-${attempt}.json`);
        } catch (error) {
          if (error && error.code === "ENOENT") break;
          return { ok: false, message: "blocked checkpoint could not be archived" };
        }
      }
      let raw;
      try {
        raw = readFileSync(file, "utf8");
      } catch (error) {
        if (!error || error.code !== "ENOENT") {
          return { ok: false, message: "blocked checkpoint could not be archived" };
        }
        raw = `${JSON.stringify(sanitizeCheckpoint(value), null, 2)}\n`;
      }
      if (containsSecret(raw)) {
        return { ok: false, message: "blocked checkpoint could not be archived" };
      }
      try {
        writeFileSync(dest, raw, { encoding: "utf8", mode: 0o600 });
      } catch {
        return { ok: false, message: "blocked checkpoint could not be archived" };
      }
      return { ok: true, path: dest };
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
