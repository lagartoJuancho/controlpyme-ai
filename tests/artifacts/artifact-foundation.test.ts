import { mkdtempSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function mapStatus(id: string): string {
  const map = read("quality/requirements-map.yml");
  const match = map.match(new RegExp(`- id: ${id}\\n[\\s\\S]*?\\n    status: (\\w+)`));
  if (match === null || match[1] === undefined) {
    throw new Error(`missing requirements-map status for ${id}`);
  }
  return match[1];
}

describe("artifact foundation", () => {
  it("pins toolchain Alpine and distroless runtime without live apk upgrade", () => {
    const dockerfile = read("deploy/Dockerfile");
    const policy = JSON.parse(read("quality/artifacts-policy.json")) as {
      platform: string;
      hostNodeVersion: string;
      containerNodeVersion: string;
      node: { major: number; imageTag: string; digest: string };
      runtime: { imageName: string; imageTag: string; digest: string; user: string };
      dockerfileFrontend: { version: string; digest: string };
      buildx: { version: string };
      buildkit: { version: string; digest: string; image: string };
    };
    expect(policy.node.major).toBe(24);
    expect(policy.hostNodeVersion).toBe("24.20.0");
    expect(policy.containerNodeVersion).toBe("24.20.0");
    expect(policy.node.imageTag).toMatch(/^24\.\d+\.\d+-alpine$/);
    expect(policy.node.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(policy.runtime.imageName).toBe("gcr.io/distroless/nodejs24-debian13");
    expect(policy.runtime.imageTag).toBe("nonroot");
    expect(policy.runtime.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(policy.platform).toBe("linux/amd64");
    const toolchainFrom = `FROM node:${policy.node.imageTag}@${policy.node.digest}`;
    const runtimeFrom = `FROM ${policy.runtime.imageName}:${policy.runtime.imageTag}@${policy.runtime.digest}`;
    expect(dockerfile).toContain(toolchainFrom);
    expect(dockerfile).toContain(runtimeFrom);
    expect(dockerfile).toContain(
      `# syntax=docker/dockerfile:${policy.dockerfileFrontend.version}@${policy.dockerfileFrontend.digest}`,
    );
    expect(dockerfile).not.toMatch(/# syntax=docker\/dockerfile:\d+(?:\.\d+)?\s*$/m);
    expect(dockerfile).not.toMatch(/apk\s+upgrade/);
    expect(dockerfile).toMatch(/FROM runtime AS cpy-api/);
    expect(dockerfile).toMatch(/FROM runtime AS cpy-worker/);
    expect(dockerfile).toMatch(/FROM runtime AS cpy-scheduler/);
    expect(dockerfile).toMatch(
      /COPY --from=compiled --chown=65532:65532 \/payload\/cpy-api\/ \/app\/\nUSER 65532/,
    );
    expect(dockerfile).toMatch(/CMD \["dist\/main\.js"\]/);
    expect(dockerfile).not.toMatch(/CMD \["node", "dist\/main\.js"\]/);
    expect(dockerfile).not.toMatch(/node:(?:24|lts|latest)(?:\s|$)/);
    expect(dockerfile).not.toMatch(
      /ARG (?:OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY|WORKOS_API_KEY|DATABASE_URL)/,
    );
    expect(dockerfile).not.toMatch(
      /ENV (?:OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY|WORKOS_API_KEY|DATABASE_URL)=/,
    );
    expect(dockerfile).not.toMatch(/COPY \. \./);
  });

  it("pins Buildx and BuildKit digests in policy and artifact workflow", () => {
    const policy = JSON.parse(read("quality/artifacts-policy.json")) as {
      dockerfileFrontend: { version: string; digest: string };
      buildx: { version: string };
      buildkit: { image: string; version: string; digest: string };
    };
    expect(policy.dockerfileFrontend.version).toBe("1.7.1");
    expect(policy.dockerfileFrontend.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(policy.buildx.version).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(policy.buildkit.version).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(policy.buildkit.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(policy.buildkit.image).toBe("moby/buildkit");
    const workflow = read(".github/workflows/artifacts.yml");
    expect(workflow).toContain(`version: ${policy.buildx.version}`);
    expect(workflow).toContain(
      `image=${policy.buildkit.image}:${policy.buildkit.version}@${policy.buildkit.digest}`,
    );
    expect(workflow).not.toMatch(/buildx-stable-1/);
    expect(workflow).toContain('node-version: "24.20.0"');
    expect(workflow).not.toMatch(/node-version:\s*"24"/);
    expect(workflow).toContain("synthetic merge candidate");
  });

  it("rebuild-check uses a fresh no-cache path and preserves the canonical archive", () => {
    const build = read("scripts/artifacts-build.mjs");
    expect(build).toContain("--no-cache");
    expect(build).toContain(".rebuild-check");
    expect(build).toContain("firstArchiveSha256");
    expect(build).toContain("secondArchiveSha256");
    expect(build).toContain("firstImageConfigId");
    expect(build).toContain("secondImageConfigId");
    expect(build).toContain("firstImageManifestDigest");
    expect(build).toContain("secondImageManifestDigest");
    expect(build).toContain("canonicalPreserved");
    expect(build).toContain("rebuild-check overwrote the canonical first cpy-api archive");
    expect(build).toMatch(/tag:\s*`\$\{services\[0\]\}:\$\{sha\}-rebuild-check`/);
    expect(build).not.toMatch(/containerArtifacts\[0\]\s*=\s*second/);
    expect(build).toContain("differenceExplanation");
    expect(build).toContain("--provenance=false");
    expect(build).toContain("--sbom=false");
    expect(read("scripts/artifacts-lib.mjs")).toContain("normalizePayloadForReproducibility");
    expect(read("scripts/artifacts-lib.mjs")).toContain("prunedAt");
    expect(read("deploy/Dockerfile")).toMatch(/FROM deps AS compiled\nARG SOURCE_DATE_EPOCH=0/);
  });

  it("keeps dockerignore strict and independent of gitignore", () => {
    const dockerignore = read(".dockerignore");
    for (const entry of [
      ".git",
      ".github",
      ".cursor",
      ".env",
      "docs",
      "tests",
      "evals",
      "coverage",
      ".venv",
      "**/node_modules",
    ]) {
      expect(dockerignore).toContain(entry);
    }
    expect(dockerignore).toContain(".env.example");
    expect(dockerignore).not.toMatch(/^!\.env\.example$/m);
    expect(read(".gitignore")).not.toEqual(dockerignore);
  });

  it("keeps web as a static SPA artifact rather than a container", () => {
    const dockerfile = read("deploy/Dockerfile");
    expect(dockerfile).not.toMatch(/AS cpy-web|nginx/i);
    expect(dockerfile).not.toMatch(/COPY apps\/web /);
    expect(read("apps/web/package.json")).toContain("vite build");
    expect(read("apps/web/package.json")).not.toMatch(/next|express|fastify/);
  });

  it("uses immutable identity in artifact filenames and forbids mutable tags", () => {
    const build = [read("scripts/artifacts-build.mjs"), read("scripts/artifacts-lib.mjs")].join(
      "\n",
    );
    expect(build).toContain("cpy-web-${sha}.tar.gz");
    expect(build).toContain("${service}-${sha}.tar");
    expect(build).toContain("assertNoMutableReleaseTag");
    expect(build).not.toMatch(
      /cpy-(?:api|worker|scheduler|web):(?:latest|stable|current|prod|staging)\b/,
    );
    const workflows = [
      read(".github/workflows/ci.yml"),
      read(".github/workflows/codeql.yml"),
      read(".github/workflows/artifacts.yml"),
    ].join("\n");
    expect(workflows).not.toMatch(
      /cpy-(?:api|worker|scheduler|web):(?:latest|stable|current|prod|staging)/,
    );
    const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    expect(pkg.scripts["artifacts:build"]).toBe("node ./scripts/artifacts-build.mjs");
    expect(pkg.scripts["artifacts:smoke"]).toBe("node ./scripts/artifacts-smoke.mjs");
    expect(pkg.scripts["artifacts:verify"]).toBe("node ./scripts/artifacts-verify.mjs");
    expect(pkg.scripts["security:containers"]).toBe("node ./scripts/artifacts-trivy.mjs");
  });

  it("marks Trivy ACTIVE while IaC and ZAP stay deferred", () => {
    const applicability = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/security-applicability.mjs"), "--require-current"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(applicability.status, `${applicability.stdout}\n${applicability.stderr}`).toBe(0);
    const report = JSON.parse(applicability.stdout) as { trivy: string; iac: string; zap: string };
    expect(report.trivy).toBe("ACTIVE");
    expect(report.iac).toBe("DEFERRED_NO_IAC");
    expect(report.zap).toBe("DEFERRED_NO_STAGING");
    expect(read("scripts/security-applicability.mjs")).not.toContain("--require-deferred");
    expect(read("quality/pr-gates.yml")).toMatch(
      /when_real_container_artifact:[\s\S]*status: active/,
    );
    expect(read(".github/workflows/artifacts.yml")).toContain("pnpm security:containers");
    expect(read("quality/artifacts-policy.json")).toContain("0.74.0");
    expect(read("quality/artifacts-policy.json")).not.toContain("latest");
  });

  it("does not mark rolling deploy, rollback, ECS, or AWS OIDC as COVERED", () => {
    expect(mapStatus("D-ARCH-303")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(mapStatus("D-ARCH-310")).toBe("PLANNED");
    expect(mapStatus("D-ARCH-311")).toBe("PLANNED");
    expect(mapStatus("D-ARCH-312")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(mapStatus("D-ARCH-343")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(mapStatus("D-ARCH-344")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(mapStatus("D-ARCH-361")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(mapStatus("D-ARCH-395")).toBe("IMPLEMENTED_UNVERIFIED");
    expect(mapStatus("D-ARCH-405")).toBe("COVERED");
    expect(mapStatus("D-ARCH-415")).toBe("IMPLEMENTED_UNVERIFIED");
  });
});

describe("manifest integrity verifier", () => {
  const git = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" });
  const gitSha = git.stdout.trim();
  const lockfile = sha256(readFileSync(join(repoRoot, "pnpm-lock.yaml")));

  function make(
    artifactBytes: Record<string, string> = {},
    manifestOverride: Record<string, unknown> = {},
  ): string {
    const directory = mkdtempSync(join(tmpdir(), "cpy-manifest-"));
    mkdirSync(directory, { recursive: true });
    const artifacts: Array<Record<string, unknown>> = [
      { name: "cpy-web", type: "static-web", filename: `cpy-web-${gitSha}.tar.gz`, sha256: "" },
      {
        name: "cpy-api",
        type: "oci-image",
        filename: `cpy-api-${gitSha}.tar`,
        sha256: "",
        imageTag: `cpy-api:${gitSha}`,
        ociDigest: null,
        imageConfigId: `sha256:${"a".repeat(64)}`,
        baseImageDigest: `sha256:${"b".repeat(64)}`,
      },
      {
        name: "cpy-worker",
        type: "oci-image",
        filename: `cpy-worker-${gitSha}.tar`,
        sha256: "",
        imageTag: `cpy-worker:${gitSha}`,
        ociDigest: null,
        imageConfigId: `sha256:${"c".repeat(64)}`,
        baseImageDigest: `sha256:${"b".repeat(64)}`,
      },
      {
        name: "cpy-scheduler",
        type: "oci-image",
        filename: `cpy-scheduler-${gitSha}.tar`,
        sha256: "",
        imageTag: `cpy-scheduler:${gitSha}`,
        ociDigest: null,
        imageConfigId: `sha256:${"d".repeat(64)}`,
        baseImageDigest: `sha256:${"b".repeat(64)}`,
      },
    ];
    for (const artifact of artifacts) {
      const name = String(artifact.name);
      const bytes = artifactBytes[name] ?? `${name}-bytes`;
      writeFileSync(join(directory, String(artifact.filename)), bytes);
      artifact.sha256 = sha256(bytes);
    }
    const manifest = {
      schemaVersion: 1,
      gitSha,
      sourceCommit: gitSha,
      hostNodeVersion: "24.20.0",
      containerNodeVersion: "24.20.0",
      pnpmVersion: "11.22.0",
      lockfileSha256: lockfile,
      platform: "linux/amd64",
      artifacts,
      ...manifestOverride,
    };
    if (Array.isArray(manifestOverride.artifacts)) {
      manifest.artifacts = manifestOverride.artifacts;
    }
    writeFileSync(
      join(directory, `release-manifest-${gitSha}.json`),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    const sums = [
      `${sha256(readFileSync(join(directory, `release-manifest-${gitSha}.json`), "utf8"))}  release-manifest-${gitSha}.json`,
      ...artifacts.map((artifact) => `${String(artifact.sha256)}  ${String(artifact.filename)}`),
    ].sort();
    writeFileSync(join(directory, `SHA256SUMS-${gitSha}`), `${sums.join("\n")}\n`);
    return directory;
  }

  function verify(directory: string, sha = gitSha) {
    return spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/artifacts-verify.mjs"), directory, "--git-sha", sha],
      { encoding: "utf8" },
    );
  }

  it("accepts a complete manifest and checksums file", () => {
    const result = verify(make());
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });

  it("fails on checksum mismatch", () => {
    const directory = make();
    writeFileSync(join(directory, `cpy-web-${gitSha}.tar.gz`), "tampered");
    const result = verify(directory);
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/checksum mismatch/);
  });

  it("fails when an artifact file is missing", () => {
    const directory = make();
    unlinkSync(join(directory, `cpy-api-${gitSha}.tar`));
    const result = verify(directory);
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/missing artifact file/);
  });

  it("fails when the git SHA does not match", () => {
    const result = verify(make(), "0".repeat(40));
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/git SHA mismatch/);
  });

  it("fails on a mutable latest image tag", () => {
    const directory = make();
    const manifestPath = join(directory, `release-manifest-${gitSha}.json`);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      artifacts: Array<{ name: string; imageTag?: string }>;
    };
    const api = manifest.artifacts.find((artifact) => artifact.name === "cpy-api");
    if (api === undefined) {
      throw new Error("missing cpy-api fixture");
    }
    api.imageTag = "cpy-api:latest";
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const result = verify(directory);
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/mutable/);
  });

  it("fails on a malformed digest", () => {
    const directory = make();
    const manifestPath = join(directory, `release-manifest-${gitSha}.json`);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      artifacts: Array<{ name: string; ociDigest: string | null }>;
    };
    const api = manifest.artifacts.find((artifact) => artifact.name === "cpy-api");
    if (api === undefined) {
      throw new Error("missing cpy-api fixture");
    }
    api.ociDigest = "sha256:not-a-digest";
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const result = verify(directory);
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toMatch(/ociDigest is malformed/);
  });
});
