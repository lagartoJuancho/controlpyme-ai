import {
  DEFAULT_CURSOR_TIMEOUT_MS,
  DEFAULT_MAX_IMPLEMENTATION_ATTEMPTS,
  DEFAULT_MAX_REMEDIATIONS,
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

  const options = {
    help: false,
    issue: null,
    withPersistence: false,
    maxRemediations: remediations.value,
    cursorTimeoutMs: timeout.value,
    maxImplementationAttempts: implementations.value,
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
    return { ok: false, message: `Unknown argument: ${arg}` };
  }

  return { ok: true, options };
}

export const HELP = `Usage: pnpm delivery:worker [--issue <number>] [--with-persistence]
       [--max-remediations <n>] [--cursor-timeout-ms <n>]
       [--max-implementation-attempts <n>]

Examples:
  pnpm delivery:worker --issue 76
  pnpm delivery:worker --help

Runs the local Delivery v2 worker through LOCAL_READY.
Does not push, open a pull request, or merge.
`;
