const SECRET_PATTERNS = [
  /ghp_[A-Za-z0-9_]{8,}/g,
  /github_pat_[A-Za-z0-9_]{8,}/g,
  /sk-[A-Za-z0-9]{8,}/g,
  /xox[baprs]-[A-Za-z0-9-]{8,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(CURSOR_API_KEY|GH_TOKEN|GITHUB_TOKEN|DELIVERY_GITHUB_TOKEN|NPM_TOKEN)\s*=\s*\S+/gi,
  /\b(CURSOR_API_KEY|GH_TOKEN|GITHUB_TOKEN|DELIVERY_GITHUB_TOKEN|NPM_TOKEN)\s*:\s*\S+/gi,
  /Bearer\s+[A-Za-z0-9._~+/-]{8,}/gi,
  /\bAKIA[0-9A-Z]{16}\b/g,
];

export function containsSecret(text) {
  const value = String(text ?? "");
  return SECRET_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(value);
  });
}

export function redact(text) {
  let value = String(text ?? "");
  for (const pattern of SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    value = value.replace(pattern, "[REDACTED]");
  }
  return value;
}

export function tail(text, max = 12_000) {
  const value = String(text ?? "");
  if (value.length <= max) return value;
  return value.slice(value.length - max);
}
