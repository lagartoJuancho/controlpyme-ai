import {
  DEFAULT_CI_TIMEOUT_MS,
  DEFAULT_CURSOR_TIMEOUT_MS,
  DEFAULT_MAX_IMPLEMENTATION_ATTEMPTS,
  DEFAULT_MAX_PUSHES,
  DEFAULT_MAX_REMEDIATIONS,
  DEFAULT_POLL_INTERVAL_MS,
} from "./constants.mjs";

function parseBoundedInt(raw, label, min, max) {
  if (raw == null || raw === "") return { ok: false, message: `Missing value for ${label}` };
  if (!/^\d+$/.test(String(raw))) return { ok: false, message: `Invalid ${label}: ${raw}` };
  const value = Number(raw);
  if (value < min || value > max) {
    return { ok: false, message: `Invalid ${label}: ${raw}` };
  }
  return { ok: true, value };
}

function envInt(env, key, fallback, min, max) {
  const raw = env[key];
  if (raw == null || raw === "") return { ok: true, value: fallback };
  return parseBoundedInt(raw, key, min, max);
}

export function parseWorkerArgs(argv, env = process.env) {
  const remediations = envInt(env, "DELIVERY_MAX_REMEDIATIONS", DEFAULT_MAX_REMEDIATIONS, 0, 20);
  if (!remediations.ok) return remediations;
  const timeout = envInt(
    env,
    "DELIVERY_CURSOR_TIMEOUT_MS",
    DEFAULT_CURSOR_TIMEOUT_MS,
    1000,
    21_600_000,
  );
  if (!timeout.ok) return timeout;
  const implementations = envInt(
    env,
    "DELIVERY_MAX_IMPLEMENTATION_ATTEMPTS",
    DEFAULT_MAX_IMPLEMENTATION_ATTEMPTS,
    1,
    10,
  );
  if (!implementations.ok) return implementations;
  const maxPushes = envInt(env, "DELIVERY_MAX_PUSHES", DEFAULT_MAX_PUSHES, 0, 20);
  if (!maxPushes.ok) return maxPushes;
  const pollIntervalMs = envInt(
    env,
    "DELIVERY_POLL_INTERVAL_MS",
    DEFAULT_POLL_INTERVAL_MS,
    30_000,
    3_600_000,
  );
  if (!pollIntervalMs.ok) return pollIntervalMs;
  const ciTimeoutMs = envInt(
    env,
    "DELIVERY_CI_TIMEOUT_MS",
    DEFAULT_CI_TIMEOUT_MS,
    60_000,
    21_600_000,
  );
  if (!ciTimeoutMs.ok) return ciTimeoutMs;

  const options = {
    help: false,
    issue: null,
    withPersistence: false,
    maxRemediations: remediations.value,
    cursorTimeoutMs: timeout.value,
    maxImplementationAttempts: implementations.value,
    maxPushes: maxPushes.value,
    pollIntervalMs: pollIntervalMs.value,
    ciTimeoutMs: ciTimeoutMs.value,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--with-persistence") {
      options.withPersistence = true;
      continue;
    }
    const take = (label, min, max) => {
      const inline = arg.startsWith(`${label}=`) ? arg.slice(label.length + 1) : argv[(index += 1)];
      return parseBoundedInt(inline, label, min, max);
    };
    if (arg === "--issue" || arg.startsWith("--issue=")) {
      const parsed = take("--issue", 1, 50_000_000);
      if (!parsed.ok) return parsed;
      options.issue = parsed.value;
      continue;
    }
    if (arg === "--max-remediations" || arg.startsWith("--max-remediations=")) {
      const parsed = take("--max-remediations", 0, 20);
      if (!parsed.ok) return parsed;
      options.maxRemediations = parsed.value;
      continue;
    }
    if (arg === "--cursor-timeout-ms" || arg.startsWith("--cursor-timeout-ms=")) {
      const parsed = take("--cursor-timeout-ms", 1000, 21_600_000);
      if (!parsed.ok) return parsed;
      options.cursorTimeoutMs = parsed.value;
      continue;
    }
    if (
      arg === "--max-implementation-attempts" ||
      arg.startsWith("--max-implementation-attempts=")
    ) {
      const parsed = take("--max-implementation-attempts", 1, 10);
      if (!parsed.ok) return parsed;
      options.maxImplementationAttempts = parsed.value;
      continue;
    }
    if (arg === "--max-pushes" || arg.startsWith("--max-pushes=")) {
      const parsed = take("--max-pushes", 0, 20);
      if (!parsed.ok) return parsed;
      options.maxPushes = parsed.value;
      continue;
    }
    if (arg === "--poll-interval-ms" || arg.startsWith("--poll-interval-ms=")) {
      const parsed = take("--poll-interval-ms", 30_000, 3_600_000);
      if (!parsed.ok) return parsed;
      options.pollIntervalMs = parsed.value;
      continue;
    }
    if (arg === "--ci-timeout-ms" || arg.startsWith("--ci-timeout-ms=")) {
      const parsed = take("--ci-timeout-ms", 60_000, 21_600_000);
      if (!parsed.ok) return parsed;
      options.ciTimeoutMs = parsed.value;
      continue;
    }
    return { ok: false, message: `Unknown argument: ${arg}` };
  }

  return { ok: true, options };
}

export const HELP = `Usage: pnpm delivery:worker [--issue <number>] [--with-persistence]
       [--max-remediations <n>] [--cursor-timeout-ms <n>]
       [--max-implementation-attempts <n>] [--max-pushes <n>]
       [--poll-interval-ms <n>] [--ci-timeout-ms <n>]

Examples:
  pnpm delivery:worker --issue 76
  pnpm delivery:worker --help

Runs the local Delivery v2 worker from issue selection through LOCAL_READY,
then continues through publish, CI observation, independent review, final gates,
squash merge, and selection of the next Ready issue (NEXT_READY).

The worker never runs \`gh workflow run\` or dispatches GitHub Actions.
Push, pull-request creation, and merge are performed by the worker outside the agent.
`;
