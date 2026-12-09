/**
 * Test/local harness connection resolution only.
 *
 * Outside tests the application pool user is `controlpyme_runtime` and the password is the
 * SecretReference `POSTGRES_PASSWORD_SECRET_REF` (`PostgresRuntimeConfig.password` in
 * @controlpyme/config). That package rejects raw `POSTGRES_PASSWORD` and `DATABASE_URL`.
 * Resolving the reference (D-ARCH-264 / D-ARCH-358) and applying it to the role are
 * production provisioning, out of scope for #67. Do not use this helper for that pool:
 * `controlpyme_runtime` is created with PASSWORD NULL and password authentication fails
 * closed until a secret adapter exists.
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
