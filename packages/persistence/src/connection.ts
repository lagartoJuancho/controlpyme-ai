/**
 * Test/local harness connection resolution.
 * Production password authority remains secret references via @controlpyme/config (later wiring).
 */
export function resolveHarnessConnectionString(env: NodeJS.ProcessEnv = process.env): string {
  const fromUrl = env.DATABASE_URL?.trim();
  if (fromUrl) {
    return fromUrl;
  }

  const host = env.POSTGRES_HOST?.trim() || "127.0.0.1";
  const port = env.POSTGRES_PORT?.trim() || "5432";
  const database = env.POSTGRES_DB?.trim() || "controlpyme";
  const user = env.POSTGRES_USER?.trim() || "controlpyme";
  const password = env.POSTGRES_PASSWORD?.trim() || "controlpyme";

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
}
