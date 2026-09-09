import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  CANONICAL_ARTIFACT,
  RELEASE_AUTHORITY,
  SafeError,
  assertEcrMappingValid,
  canonicalChecksumName,
  canonicalManifestName,
  decideEcrPromotionAction,
  evaluateEcsServiceSmoke,
  immutableArchiveTag,
  loginDockerToEcr,
  promoteVerifiedImageToEcr,
  resolveChecksumAuthority,
  resolveOciArtifact,
  sha256Bytes,
  verifyArtifactDirectory,
  verifyServedWebBytes,
  waitForApiHealth,
} from "../../scripts/staging-promote.mjs";
import { imageArchiveName, webArchiveName } from "../../scripts/artifacts-lib.mjs";

const sha = CANONICAL_ARTIFACT.sourceSha;
const localManifestDigests = {
  "cpy-api": `sha256:${"a".repeat(64)}`,
  "cpy-worker": `sha256:${"b".repeat(64)}`,
  "cpy-scheduler": `sha256:${"c".repeat(64)}`,
};
const configIds = {
  "cpy-api": `sha256:${"1".repeat(64)}`,
  "cpy-worker": `sha256:${"2".repeat(64)}`,
  "cpy-scheduler": `sha256:${"3".repeat(64)}`,
};

const temps: string[] = [];
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

afterEach(() => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function fileSha(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function makeCanonicalLayout(opts?: {
  checksumName?: string;
  extraChecksum?: string;
  mutateDigest?: Partial<Record<string, string | null>>;
  mutateConfigId?: Partial<Record<string, string | null>>;
  duplicateService?: string;
  omitDigest?: string;
  omitConfigId?: string;
  corruptArchiveSha?: boolean;
}): { dir: string; archives: Record<string, { filename: string; sha256: string }> } {
  const dir = mkdtempSync(join(tmpdir(), "cpy-promote-"));
  temps.push(dir);

  const indexHtml = Buffer.from(
    "<!doctype html><html><head><title>canonical</title></head><body>controlpyme</body></html>\n",
    "utf8",
  );
  const webDist = join(dir, "web-dist");
  mkdirSync(webDist);
  writeFileSync(join(webDist, "index.html"), indexHtml);

  const webName = webArchiveName(sha);
  const webBody = Buffer.concat([Buffer.from("web-archive-v1\n"), indexHtml, randomBytes(16)]);
  writeFileSync(join(dir, webName), webBody);

  const archives: Record<string, { filename: string; sha256: string }> = {};
  for (const service of ["cpy-api", "cpy-worker", "cpy-scheduler"] as const) {
    const filename = imageArchiveName(service, sha);
    const body = Buffer.from(`oci-save-${service}-${sha}\n`);
    writeFileSync(join(dir, filename), body);
    archives[service] = { filename, sha256: fileSha(body) };
  }

  const artifacts: Array<Record<string, unknown>> = [
    ...(["cpy-api", "cpy-worker", "cpy-scheduler"] as const).map((name) => {
      let digest: string | null | undefined = localManifestDigests[name];
      let configId: string | null | undefined = configIds[name];
      if (opts?.omitDigest === name) digest = undefined;
      if (opts?.omitConfigId === name) configId = undefined;
      if (opts?.mutateDigest && name in opts.mutateDigest) {
        digest = opts.mutateDigest[name];
      }
      if (opts?.mutateConfigId && name in opts.mutateConfigId) {
        configId = opts.mutateConfigId[name];
      }
      const archiveSha = opts?.corruptArchiveSha ? "0".repeat(64) : archives[name].sha256;
      return {
        name,
        type: "oci-image",
        filename: archives[name].filename,
        sha256: archiveSha,
        ...(configId === undefined ? {} : { imageConfigId: configId }),
        ...(digest === undefined ? {} : { imageManifestDigest: digest }),
      };
    }),
    {
      name: "cpy-web",
      type: "static-web",
      filename: webName,
      sha256: fileSha(webBody),
    },
  ];

  if (opts?.duplicateService) {
    artifacts.push({ ...artifacts.find((a) => a.name === opts.duplicateService)! });
  }

  const manifest = {
    schema: "controlpyme.release-manifest.v1",
    gitSha: sha,
    sourceCommit: sha,
    artifacts,
  };
  writeFileSync(join(dir, canonicalManifestName(sha)), `${JSON.stringify(manifest, null, 2)}\n`);

  const sumsLines = [
    `${archives["cpy-api"].sha256}  ${archives["cpy-api"].filename}`,
    `${archives["cpy-worker"].sha256}  ${archives["cpy-worker"].filename}`,
    `${archives["cpy-scheduler"].sha256}  ${archives["cpy-scheduler"].filename}`,
    `${fileSha(webBody)}  ${webName}`,
  ];
  const checksumName = opts?.checksumName ?? canonicalChecksumName(sha);
  writeFileSync(join(dir, checksumName), `${sumsLines.join("\n")}\n`);
  if (opts?.extraChecksum) {
    writeFileSync(join(dir, opts.extraChecksum), `${sumsLines.join("\n")}\n`);
  }

  return { dir, archives };
}

describe("artifacts-policy release authority", () => {
  it("releaseAuthority is archiveSha256 and imageManifestDigest is non-registry", () => {
    const policy = JSON.parse(
      readFileSync(join(repoRoot, "quality/artifacts-policy.json"), "utf8"),
    );
    expect(policy.digestSemantics.releaseAuthority).toBe("archiveSha256");
    expect(RELEASE_AUTHORITY).toBe("archiveSha256");
    expect(policy.digestSemantics.imageManifestDigest).toMatch(/not an ECR\/GHCR registry digest/i);
    expect(policy.digestSemantics.ociDigest).toMatch(/mint a new registry manifest digest/i);
  });
});

describe("staging promote checksum authority (#19 layout)", () => {
  it("exact SHA256SUMS-${canonical sourceSha} passes", async () => {
    const { dir } = makeCanonicalLayout();
    expect(canonicalChecksumName(sha)).toBe("SHA256SUMS-e62a0ee779e5d0edb82e2efcbce6142608f80c2f");
    const verified = await verifyArtifactDirectory(dir);
    expect(verified.sumsName).toBe(canonicalChecksumName(sha));
    expect(verified.releaseAuthority).toBe("archiveSha256");
  });

  it("bare SHA256SUMS fails", () => {
    const { dir } = makeCanonicalLayout({ checksumName: "SHA256SUMS" });
    expect(() => resolveChecksumAuthority(dir, sha)).toThrow(/SHA256SUMS_WRONG_AUTHORITY/);
  });

  it("wrong-SHA checksum authority fails", () => {
    const { dir } = makeCanonicalLayout({
      checksumName: `SHA256SUMS-${"deadbeef".repeat(5)}`,
    });
    expect(() => resolveChecksumAuthority(dir, sha)).toThrow(/SHA256SUMS_WRONG_AUTHORITY/);
  });

  it("ambiguous checksum authorities fail", async () => {
    const { dir } = makeCanonicalLayout({
      checksumName: canonicalChecksumName(sha),
      extraChecksum: "SHA256SUMS",
    });
    await expect(verifyArtifactDirectory(dir)).rejects.toMatchObject({
      code: "SHA256SUMS_AMBIGUOUS",
    });
  });

  it("archive SHA mismatch fails", async () => {
    const { dir } = makeCanonicalLayout({ corruptArchiveSha: true });
    await expect(verifyArtifactDirectory(dir)).rejects.toMatchObject({
      code: "OCI_ARCHIVE_SHA_MISMATCH",
    });
  });
});

describe("staging promote web exact byte identity", () => {
  it("exact promoted HTML passes", () => {
    const html = Buffer.from("<html><body>exact</body></html>");
    const expected = sha256Bytes(html);
    expect(verifyServedWebBytes(expected, html)).toEqual({
      expectedIndexSha256: expected,
      servedIndexSha256: expected,
      exactMatch: true,
    });
  });

  it("different valid HTML fails", () => {
    const expected = sha256Bytes(Buffer.from("<html><body>a</body></html>"));
    expect(() =>
      verifyServedWebBytes(expected, Buffer.from("<html><body>b</body></html>")),
    ).toThrow(/WEB_SMOKE_CONTENT_MISMATCH/);
  });

  it("generic HTML fallback removed", () => {
    const src = readFileSync(join(repoRoot, "scripts/staging-promote.mjs"), "utf8");
    expect(src).not.toMatch(/includes\(["']<html/);
  });
});

describe("staging promote API health wait", () => {
  it("retries until 200 ok payload", async () => {
    let n = 0;
    const fetchImpl = async () => {
      n += 1;
      if (n < 3) return { status: 503, json: async () => ({}) };
      return { status: 200, json: async () => ({ status: "ok" }) };
    };
    const r = await waitForApiHealth(
      "example.cloudfront.net",
      { STAGING_SMOKE_API_TIMEOUT_MS: "5000", STAGING_SMOKE_API_INTERVAL_MS: "5" },
      fetchImpl as typeof fetch,
    );
    expect(r).toEqual({ status: 200, body: { status: "ok" } });
    expect(n).toBe(3);
  });

  it("fails closed on timeout", async () => {
    await expect(
      waitForApiHealth(
        "example.cloudfront.net",
        { STAGING_SMOKE_API_TIMEOUT_MS: "25", STAGING_SMOKE_API_INTERVAL_MS: "5" },
        (async () => ({ status: 502, json: async () => ({}) })) as typeof fetch,
      ),
    ).rejects.toMatchObject({ code: "API_HEALTH_HTTP_FAILED" });
  });
});

describe("staging promote ECS current-deployment failure detection", () => {
  const runtimeStartedAt = "2026-09-09T10:00:00Z";
  const taskDef =
    "arn:aws:ecs:sa-east-1:009293460199:task-definition/controlpyme-staging-cpy-api:12";
  const runningTask =
    "arn:aws:ecs:sa-east-1:009293460199:task/controlpyme-staging/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

  it("1/1/0 with no current-run stopped task passes", () => {
    expect(
      evaluateEcsServiceSmoke({
        service: "cpy-api",
        desiredCount: 1,
        runningCount: 1,
        pendingCount: 0,
        taskDefinitionArn: taskDef,
        runningTaskArn: runningTask,
        runtimeStartedAt,
        stoppedTasks: [],
      }).smokeVerdict,
    ).toBe("PASS");
  });

  it("1/1/0 with current-deployment task stopped recently fails", () => {
    expect(() =>
      evaluateEcsServiceSmoke({
        service: "cpy-api",
        desiredCount: 1,
        runningCount: 1,
        pendingCount: 0,
        taskDefinitionArn: taskDef,
        runningTaskArn: runningTask,
        runtimeStartedAt,
        stoppedTasks: [
          {
            taskArn: "arn:aws:ecs:sa-east-1:009293460199:task/controlpyme-staging/dead",
            taskDefinitionArn: taskDef,
            stoppedAt: "2026-09-09T10:01:00Z",
          },
        ],
      }),
    ).toThrow(/ECS_CURRENT_DEPLOYMENT_FAILURE:cpy-api/);
  });

  it("old deployment failure does not false-fail", () => {
    expect(
      evaluateEcsServiceSmoke({
        service: "cpy-api",
        desiredCount: 1,
        runningCount: 1,
        pendingCount: 0,
        taskDefinitionArn: taskDef,
        runningTaskArn: runningTask,
        runtimeStartedAt,
        stoppedTasks: [
          {
            taskArn: "arn:aws:ecs:sa-east-1:009293460199:task/controlpyme-staging/old",
            taskDefinitionArn: taskDef,
            stoppedAt: "2026-09-09T09:59:00Z",
          },
        ],
      }).smokeVerdict,
    ).toBe("PASS");
  });
});

describe("staging promote ECR mapping authority model", () => {
  it("canonical archive SHA authority accepted", async () => {
    const { dir, archives } = makeCanonicalLayout();
    const verified = await verifyArtifactDirectory(dir);
    expect(verified.ociArtifacts["cpy-api"].sha256).toBe(archives["cpy-api"].sha256);
  });

  it("loaded imageConfigId mismatch fails", () => {
    const artifact = {
      sha256: "a".repeat(64),
      imageConfigId: configIds["cpy-api"],
      imageManifestDigest: localManifestDigests["cpy-api"],
    };
    expect(() =>
      promoteVerifiedImageToEcr({
        service: "cpy-api",
        artifact,
        archiveSha256: artifact.sha256,
        localImageRef: "local-image",
        accountId: "009293460199",
        region: "sa-east-1",
        deps: {
          inspectLocalConfigId: () => `sha256:${"9".repeat(64)}`,
          describeTag: () => ({ exists: false }),
          pushImage: () => {
            throw new Error("should not push");
          },
          inspectRegistryConfigId: () => configIds["cpy-api"],
        },
      }),
    ).toThrow(/LOADED_IMAGE_CONFIG_MISMATCH/);
  });

  it("valid ECR registry digest different from local imageManifestDigest is accepted", () => {
    const archiveSha = "a".repeat(64);
    const ecrRegistryDigest = `sha256:${"e".repeat(64)}`;
    expect(ecrRegistryDigest).not.toBe(localManifestDigests["cpy-api"]);
    const reused = promoteVerifiedImageToEcr({
      service: "cpy-api",
      artifact: {
        sha256: archiveSha,
        imageConfigId: configIds["cpy-api"],
        imageManifestDigest: localManifestDigests["cpy-api"],
      },
      archiveSha256: archiveSha,
      localImageRef: "local-image",
      accountId: "009293460199",
      region: "sa-east-1",
      deps: {
        inspectLocalConfigId: () => configIds["cpy-api"],
        describeTag: () => ({ exists: true, digest: ecrRegistryDigest }),
        pushImage: () => {
          throw new Error("must not push");
        },
        inspectRegistryConfigId: () => configIds["cpy-api"],
      },
    });
    expect(reused.ecrRegistryDigest).toBe(ecrRegistryDigest);
    expect(reused.canonicalLocalImageManifestDigest).toBe(localManifestDigests["cpy-api"]);
    expect(reused.ecrRegistryDigest).not.toBe(reused.canonicalLocalImageManifestDigest);
    expect(reused.releaseAuthority).toBe("archiveSha256");
    assertEcrMappingValid(reused);
  });

  it("malformed ECR registry digest fails", () => {
    expect(() =>
      promoteVerifiedImageToEcr({
        service: "cpy-api",
        artifact: {
          sha256: "a".repeat(64),
          imageConfigId: configIds["cpy-api"],
          imageManifestDigest: localManifestDigests["cpy-api"],
        },
        archiveSha256: "a".repeat(64),
        localImageRef: "local-image",
        accountId: "009293460199",
        region: "sa-east-1",
        deps: {
          inspectLocalConfigId: () => configIds["cpy-api"],
          describeTag: () => ({ exists: true, digest: "sha256:not-a-digest" }),
          pushImage: () => undefined,
          inspectRegistryConfigId: () => configIds["cpy-api"],
        },
      }),
    ).toThrow(/INVALID_DIGEST_FORM/);
  });

  it("registry config ID mismatch fails", () => {
    expect(() =>
      promoteVerifiedImageToEcr({
        service: "cpy-api",
        artifact: {
          sha256: "a".repeat(64),
          imageConfigId: configIds["cpy-api"],
          imageManifestDigest: localManifestDigests["cpy-api"],
        },
        archiveSha256: "a".repeat(64),
        localImageRef: "local-image",
        accountId: "009293460199",
        region: "sa-east-1",
        deps: {
          inspectLocalConfigId: () => configIds["cpy-api"],
          describeTag: () => ({ exists: true, digest: `sha256:${"e".repeat(64)}` }),
          pushImage: () => undefined,
          inspectRegistryConfigId: () => `sha256:${"f".repeat(64)}`,
        },
      }),
    ).toThrow(/REGISTRY_IMAGE_CONFIG_MISMATCH/);
  });

  it("immutable archive-derived tag is deterministic", () => {
    const archiveSha = "ab".repeat(32);
    expect(immutableArchiveTag(archiveSha)).toBe(`archive-${archiveSha}`);
    expect(immutableArchiveTag(archiveSha)).toBe(immutableArchiveTag(archiveSha));
  });

  it("first promotion path pushes once; existing tag does not push again", () => {
    const archiveSha = "cd".repeat(32);
    const ecrDigest = `sha256:${"e".repeat(64)}`;
    let pushes = 0;
    const artifact = {
      sha256: archiveSha,
      imageConfigId: configIds["cpy-api"],
      imageManifestDigest: localManifestDigests["cpy-api"],
    };
    const store = new Map<string, string>();
    const deps = {
      inspectLocalConfigId: () => configIds["cpy-api"],
      describeTag: (repo: string, tag: string) => {
        const key = `${repo}:${tag}`;
        if (!store.has(key)) return { exists: false as const };
        return { exists: true as const, digest: store.get(key)! };
      },
      pushImage: (_local: string, repo: string, tag: string) => {
        pushes += 1;
        store.set(`${repo}:${tag}`, ecrDigest);
      },
      inspectRegistryConfigId: () => configIds["cpy-api"],
    };
    const first = promoteVerifiedImageToEcr({
      service: "cpy-api",
      artifact,
      archiveSha256: archiveSha,
      localImageRef: "local",
      accountId: "009293460199",
      region: "sa-east-1",
      deps,
    });
    expect(first.promotionAction).toBe("push");
    expect(pushes).toBe(1);
    const second = promoteVerifiedImageToEcr({
      service: "cpy-api",
      artifact,
      archiveSha256: archiveSha,
      localImageRef: "local",
      accountId: "009293460199",
      region: "sa-east-1",
      deps,
    });
    expect(second.promotionAction).toBe("reuse");
    expect(pushes).toBe(1);
    expect(second.ecrRegistryDigest).toBe(first.ecrRegistryDigest);
    expect(decideEcrPromotionAction(true)).toBe("reuse");
    expect(decideEcrPromotionAction(false)).toBe("push");
  });

  it("missing/malformed local imageManifestDigest fails; duplicate/missing artifact fails", () => {
    const { dir } = makeCanonicalLayout({ omitDigest: "cpy-worker" });
    const manifest = JSON.parse(readFileSync(join(dir, canonicalManifestName(sha)), "utf8"));
    expect(() => resolveOciArtifact(manifest, "cpy-worker")).toThrow(
      /OCI_LOCAL_MANIFEST_DIGEST_MISSING/,
    );

    const { dir: dir2 } = makeCanonicalLayout({
      mutateDigest: { "cpy-scheduler": "sha256:not-a-digest" },
    });
    const m2 = JSON.parse(readFileSync(join(dir2, canonicalManifestName(sha)), "utf8"));
    expect(() => resolveOciArtifact(m2, "cpy-scheduler")).toThrow(/INVALID_DIGEST_FORM/);

    const { dir: dir3 } = makeCanonicalLayout({ duplicateService: "cpy-api" });
    const m3 = JSON.parse(readFileSync(join(dir3, canonicalManifestName(sha)), "utf8"));
    expect(() => resolveOciArtifact(m3, "cpy-api")).toThrow(/OCI_MANIFEST_ARTIFACT_DUPLICATE/);
  });

  it("source does not equate ECR registry digest to local imageManifestDigest", () => {
    const src = readFileSync(join(repoRoot, "scripts/staging-promote.mjs"), "utf8");
    expect(src).not.toContain("digestMatch: true");
    expect(src).not.toContain("ECR_DIGEST_MISMATCH");
    expect(src).not.toContain("actualEcrDigest !== canonicalImageManifestDigest");
    expect(src).toContain("canonicalLocalImageManifestDigest");
    expect(src).toContain("ecrRegistryDigest");
    expect(src).toContain("releaseAuthority: RELEASE_AUTHORITY");
    expect(src).not.toMatch(/\bdocker build\b|\bpnpm build\b|\bvite build\b/);
    expect(src).not.toMatch(/image_tag_mutability\s*=\s*"MUTABLE"/);
  });
});

describe("ECR auth safety", () => {
  it("loginDockerToEcr uses stdin and never returns the token", () => {
    let seenPassword: string | undefined;
    const result = loginDockerToEcr({
      accountId: "009293460199",
      region: "sa-east-1",
      getLoginPassword: () => "super-secret-token",
      dockerLogin: (host, password) => {
        expect(host).toBe("009293460199.dkr.ecr.sa-east-1.amazonaws.com");
        seenPassword = password;
      },
    });
    expect(result.authenticated).toBe(true);
    expect(seenPassword).toBe("super-secret-token");
    expect(JSON.stringify(result)).not.toContain("super-secret-token");
  });

  it("source authenticates before push and avoids logging credentials", () => {
    const src = readFileSync(join(repoRoot, "scripts/staging-promote.mjs"), "utf8");
    const execStart = src.indexOf("export async function executePromotion");
    expect(execStart).toBeGreaterThan(-1);
    const loginInExec = src.indexOf("loginDockerToEcr({ accountId, region })", execStart);
    const serviceLoop = src.indexOf("for (const service of SERVICES)", execStart);
    expect(loginInExec).toBeGreaterThan(-1);
    expect(serviceLoop).toBeGreaterThan(loginInExec);
    expect(src).toContain("--password-stdin");
    expect(src).not.toMatch(/console\.(log|error|warn)\([^)]*password/i);
  });
});

describe("canonical resting state and concurrency", () => {
  it("deploy/plan/teardown share concurrency group and resting digests", () => {
    for (const wf of ["staging-deploy.yml", "staging-plan.yml", "staging-teardown.yml"]) {
      const body = readFileSync(join(repoRoot, `.github/workflows/${wf}`), "utf8");
      expect(body).toContain("group: controlpyme-staging-sa-east-1");
      expect(body).toContain("cancel-in-progress: false");
      expect(body).toContain('image_digests={api="",worker="",scheduler=""}');
    }
    const deploy = readFileSync(join(repoRoot, ".github/workflows/staging-deploy.yml"), "utf8");
    expect(deploy).toContain("Teardown to canonical resting state");
    expect(deploy).toContain("detailed-exitcode");
    expect(deploy).toContain("CONVERGENCE_FAILED");
    expect(deploy.indexOf("loginDockerToEcr")).toBe(-1); // login is in script, not yaml
  });
});
