import { readFileSync } from "node:fs";

export const forbiddenRedisPackageNames = ["redis", "ioredis", "bullmq", "bull"] as const;

export type RedisGuardFinding = {
  readonly file: string;
  readonly reason: string;
};

function dependencyKeys(manifest: unknown): string[] {
  if (typeof manifest !== "object" || manifest === null) {
    return [];
  }
  const record = manifest as Record<string, unknown>;
  const blocks = [record.dependencies, record.devDependencies, record.optionalDependencies];
  return blocks.flatMap((block) =>
    typeof block === "object" && block !== null ? Object.keys(block) : [],
  );
}

export function findingsFromPackageManifest(file: string, manifest: unknown): RedisGuardFinding[] {
  return dependencyKeys(manifest)
    .filter((name) =>
      forbiddenRedisPackageNames.some(
        (forbidden) => name === forbidden || name.startsWith(`${forbidden}/`),
      ),
    )
    .map((name) => ({
      file,
      reason: `canonical package dependency ${name} reintroduces Redis/BullMQ`,
    }));
}

export function findingsFromComposeYaml(file: string, contents: string): RedisGuardFinding[] {
  const findings: RedisGuardFinding[] = [];
  if (/^\s+redis:\s*$/m.test(contents) || /^\s+redis:\s+/m.test(contents)) {
    findings.push({ file, reason: "compose service named redis" });
  }
  if (/image:\s*['"]?redis(?:[:/]|$)/m.test(contents)) {
    findings.push({ file, reason: "compose image uses redis" });
  }
  if (/^\s+redis_data:/m.test(contents)) {
    findings.push({ file, reason: "compose volume redis_data" });
  }
  return findings;
}

export function findingsFromPythonProject(file: string, contents: string): RedisGuardFinding[] {
  const findings: RedisGuardFinding[] = [];
  if (/"redis"|'redis'/.test(contents)) {
    findings.push({ file, reason: "Python project lists redis" });
  }
  if (/"rq"|'rq'/.test(contents) && /dependencies\s*=/.test(contents)) {
    findings.push({ file, reason: "Python project lists rq (Redis Queue)" });
  }
  return findings;
}

export function scanRedisFiles(
  files: ReadonlyArray<{ path: string; contents: string }>,
): RedisGuardFinding[] {
  return files.flatMap((file) => {
    if (file.path.endsWith("compose.yaml") || file.path.endsWith("compose.yml")) {
      return findingsFromComposeYaml(file.path, file.contents);
    }
    if (file.path.endsWith("pyproject.toml")) {
      return findingsFromPythonProject(file.path, file.contents);
    }
    if (file.path.endsWith("package.json")) {
      return findingsFromPackageManifest(file.path, JSON.parse(file.contents) as unknown);
    }
    return [];
  });
}

export function readUtf8(path: string): string {
  return readFileSync(path, "utf8");
}
