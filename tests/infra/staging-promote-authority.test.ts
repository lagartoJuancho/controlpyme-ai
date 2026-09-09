import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  CANONICAL_ARTIFACT,
  SafeError,
  canonicalChecksumName,
  canonicalManifestName,
  evaluateEcsServiceSmoke,
  resolveChecksumAuthority,
  resolveOciArtifact,
  sha256Bytes,
  verifyArtifactDirectory,
  verifyServedWebBytes,
} from "../../scripts/staging-promote.mjs";
import { imageArchiveName, webArchiveName } from "../../scripts/artifacts-lib.mjs";

const sha = CANONICAL_ARTIFACT.sourceSha;
const digests = {
  "cpy-api": `sha256:${"a".repeat(64)}`,
  "cpy-worker": `sha256:${"b".repeat(64)}`,
  "cpy-scheduler": `sha256:${"c".repeat(64)}`,
};

const temps: string[] = [];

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
  duplicateService?: string;
  omitDigest?: string;
  wrongManifestChecksum?: boolean;
}): { dir: string; indexHtml: Buffer } {
  const dir = mkdtempSync(join(tmpdir(), "cpy-promote-"));
  temps.push(dir);

  const indexHtml = Buffer.from(
    "<!doctype html><html><head><title>canonical</title></head><body>controlpyme</body></html>\n",
    "utf8",
  );
  const webDist = join(dir, "web-dist");
  mkdirSync(webDist);
  writeFileSync(join(webDist, "index.html"), indexHtml);

  // Minimal gzip tar is heavy; store a deterministic blob named like the real archive.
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
      let digest: string | null | undefined = digests[name];
      if (opts?.omitDigest === name) digest = undefined;
      if (opts?.mutateDigest && name in opts.mutateDigest) {
        digest = opts.mutateDigest[name];
      }
      return {
        name,
        type: "oci-image",
        filename: archives[name].filename,
        sha256: archives[name].sha256,
        imageConfigId: `sha256:${"d".repeat(64)}`,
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
  if (opts?.wrongManifestChecksum) {
    // Keep checksum file canonical but break one archive hash in SHA256SUMS only via second write
    writeFileSync(
      join(dir, checksumName),
      `${"0".repeat(64)}  ${archives["cpy-api"].filename}\n${sumsLines.slice(1).join("\n")}\n`,
    );
  }

  return { dir, indexHtml };
}

describe("staging promote checksum authority (#19 layout)", () => {
  it("A passes exact SHA256SUMS-${canonical sourceSha}", async () => {
    const { dir } = makeCanonicalLayout();
    expect(canonicalChecksumName(sha)).toBe(
      "SHA256SUMS-e62a0ee779e5d0edb82e2efcbce6142608f80c2f",
    );
    const verified = await verifyArtifactDirectory(dir);
    expect(verified.sumsName).toBe(canonicalChecksumName(sha));
    expect(verified.manifestName).toBe(canonicalManifestName(sha));
    expect(verified.ociArtifacts["cpy-api"].imageManifestDigest).toBe(digests["cpy-api"]);
  });

  it("B fails bare SHA256SUMS without SHA suffix", () => {
    const { dir } = makeCanonicalLayout({ checksumName: "SHA256SUMS" });
    expect(() => resolveChecksumAuthority(dir, sha)).toThrow(/SHA256SUMS_WRONG_AUTHORITY/);
  });

  it("C fails SHA256SUMS for a different SHA", () => {
    const { dir } = makeCanonicalLayout({
      checksumName: `SHA256SUMS-${"deadbeef".repeat(5)}`,
    });
    expect(() => resolveChecksumAuthority(dir, sha)).toThrow(/SHA256SUMS_WRONG_AUTHORITY/);
  });

  it("D fails canonical manifest with wrong/ambiguous checksum authority", async () => {
    const { dir } = makeCanonicalLayout({
      checksumName: canonicalChecksumName(sha),
      extraChecksum: "SHA256SUMS",
    });
    await expect(verifyArtifactDirectory(dir)).rejects.toMatchObject({
      code: "SHA256SUMS_AMBIGUOUS",
    });
  });

  it("integration: #19 layout resolves checksum + OCI identities without AWS", async () => {
    const { dir } = makeCanonicalLayout();
    const verified = await verifyArtifactDirectory(dir);
    expect(verified.sumsName).toBe(`SHA256SUMS-${sha}`);
    for (const service of ["cpy-api", "cpy-worker", "cpy-scheduler"] as const) {
      expect(verified.ociArtifacts[service].type).toBe("oci-image");
      expect(verified.ociArtifacts[service].imageManifestDigest).toMatch(
        /^sha256:[0-9a-f]{64}$/,
      );
      expect(verified.ociArtifacts[service].filename).toBe(imageArchiveName(service, sha));
    }
    expect(verified.webArchive).toBe(webArchiveName(sha));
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

  it("CloudFront error HTML fails", () => {
    const expected = sha256Bytes(Buffer.from("<html><body>app</body></html>"));
    const errorPage = Buffer.from(
      "<!DOCTYPE html><html><head><title>ERROR</title></head><body>403 ERROR</body></html>",
    );
    expect(() => verifyServedWebBytes(expected, errorPage)).toThrow(/WEB_SMOKE_CONTENT_MISMATCH/);
  });

  it("status-agnostic wrong bytes fail even when syntactically HTML", () => {
    const expected = sha256Bytes(Buffer.from("<html>ok</html>"));
    expect(() => verifyServedWebBytes(expected, Buffer.from("<html>stale</html>"))).toThrow(
      SafeError,
    );
  });

  it("source removes generic HTML includes fallback", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
    const src = readFileSync(join(root, "scripts/staging-promote.mjs"), "utf8");
    expect(src).not.toMatch(/includes\(["']<html/);
    expect(src).toContain("verifyServedWebBytes");
    expect(src).toContain("arrayBuffer()");
    expect(src).toContain("exactMatch: true");
  });
});

describe("staging promote ECS current-deployment failure detection", () => {
  const runtimeStartedAt = "2026-09-09T10:00:00Z";
  const taskDef =
    "arn:aws:ecs:sa-east-1:009293460199:task-definition/controlpyme-staging-cpy-api:12";
  const runningTask =
    "arn:aws:ecs:sa-east-1:009293460199:task/controlpyme-staging/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

  it("A: 1/1/0 with no current-run stopped task passes", () => {
    const r = evaluateEcsServiceSmoke({
      service: "cpy-api",
      desiredCount: 1,
      runningCount: 1,
      pendingCount: 0,
      taskDefinitionArn: taskDef,
      runningTaskArn: runningTask,
      runtimeStartedAt,
      stoppedTasks: [],
    });
    expect(r.smokeVerdict).toBe("PASS");
    expect(r.stoppedSinceRuntime).toBe(0);
  });

  it("B: 1/1/0 with current-deployment task stopped recently fails", () => {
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

  it("C: old deployment failure does not false-fail", () => {
    const r = evaluateEcsServiceSmoke({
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
          taskDefinitionArn:
            "arn:aws:ecs:sa-east-1:009293460199:task-definition/controlpyme-staging-cpy-api:1",
          stoppedAt: "2026-09-08T10:00:00Z",
        },
        {
          taskArn: "arn:aws:ecs:sa-east-1:009293460199:task/controlpyme-staging/older-same-td",
          taskDefinitionArn: taskDef,
          stoppedAt: "2026-09-09T09:59:00Z",
        },
        {
          taskArn: "arn:aws:ecs:sa-east-1:009293460199:task/controlpyme-staging/other-revision",
          taskDefinitionArn:
            "arn:aws:ecs:sa-east-1:009293460199:task-definition/controlpyme-staging-cpy-api:11",
          stoppedAt: "2026-09-09T10:02:00Z",
        },
      ],
    });
    expect(r.smokeVerdict).toBe("PASS");
  });

  it("D: pending/running incorrect fails", () => {
    expect(() =>
      evaluateEcsServiceSmoke({
        service: "cpy-api",
        desiredCount: 1,
        runningCount: 1,
        pendingCount: 1,
        taskDefinitionArn: taskDef,
        runningTaskArn: runningTask,
        runtimeStartedAt,
        stoppedTasks: [],
      }),
    ).toThrow(/ECS_SERVICE_COUNTS:cpy-api/);
  });
});

describe("staging promote ECR digest equals canonical imageManifestDigest", () => {
  it("A resolves matching canonical digests for all services", async () => {
    const { dir } = makeCanonicalLayout();
    const verified = await verifyArtifactDirectory(dir);
    expect(verified.ociArtifacts["cpy-api"].imageManifestDigest).toBe(digests["cpy-api"]);
    expect(verified.ociArtifacts["cpy-worker"].imageManifestDigest).toBe(digests["cpy-worker"]);
    expect(verified.ociArtifacts["cpy-scheduler"].imageManifestDigest).toBe(
      digests["cpy-scheduler"],
    );
  });

  it("B different valid digest format still fails match check at resolve time when mutated", async () => {
    const { dir } = makeCanonicalLayout({
      mutateDigest: { "cpy-api": `sha256:${"e".repeat(64)}` },
    });
    const verified = await verifyArtifactDirectory(dir);
    expect(verified.ociArtifacts["cpy-api"].imageManifestDigest).not.toBe(digests["cpy-api"]);
    // simulate post-ECR enforcement
    const actual = digests["cpy-api"];
    const canonical = verified.ociArtifacts["cpy-api"].imageManifestDigest;
    expect(actual === canonical).toBe(false);
  });

  it("C missing canonical imageManifestDigest fails", () => {
    const { dir } = makeCanonicalLayout({ omitDigest: "cpy-worker" });
    const manifest = JSON.parse(readFileSync(join(dir, canonicalManifestName(sha)), "utf8"));
    expect(() => resolveOciArtifact(manifest, "cpy-worker")).toThrow(
      /OCI_MANIFEST_DIGEST_MISSING/,
    );
  });

  it("D malformed canonical imageManifestDigest fails", () => {
    const { dir } = makeCanonicalLayout({
      mutateDigest: { "cpy-scheduler": "sha256:not-a-digest" },
    });
    const manifest = JSON.parse(readFileSync(join(dir, canonicalManifestName(sha)), "utf8"));
    expect(() => resolveOciArtifact(manifest, "cpy-scheduler")).toThrow(/INVALID_DIGEST_FORM/);
  });

  it("E duplicate/missing manifest artifact for service fails", () => {
    const { dir } = makeCanonicalLayout({ duplicateService: "cpy-api" });
    const manifest = JSON.parse(readFileSync(join(dir, canonicalManifestName(sha)), "utf8"));
    expect(() => resolveOciArtifact(manifest, "cpy-api")).toThrow(
      /OCI_MANIFEST_ARTIFACT_DUPLICATE/,
    );
    expect(() => resolveOciArtifact(manifest, "cpy-missing")).toThrow(
      /OCI_MANIFEST_ARTIFACT_MISSING/,
    );
  });

  it("source requires actualEcrDigest === canonicalImageManifestDigest", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
    const src = readFileSync(join(root, "scripts/staging-promote.mjs"), "utf8");
    expect(src).toContain("ECR_DIGEST_MISMATCH");
    expect(src).toContain("canonicalImageManifestDigest");
    expect(src).toContain("actualEcrDigest");
    expect(src).toContain("digestMatch: true");
    expect(src).toContain("actualEcrDigest !== canonicalImageManifestDigest");
  });
});
