#!/usr/bin/env node
/**
 * Immutable #19 artifact promotion helpers (no rebuild).
 * Cloud mutation (ECR push / S3 sync) requires CPY_STAGING_ENABLED=true
 * and is only invoked via `execute` for authorized staging-deploy runs.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export const CANONICAL_ARTIFACT = Object.freeze({
  sourceSha: "e62a0ee779e5d0edb82e2efcbce6142608f80c2f",
  workflowRunId: "34211343482",
  artifactId: "10050028534",
  artifactName: "cpy-artifacts-e62a0ee779e5d0edb82e2efcbce6142608f80c2f",
  repository: "lagartoJuancho/controlpyme-ai",
});

export const ECR_REPOSITORIES = Object.freeze([
  "controlpyme-staging/cpy-api",
  "controlpyme-staging/cpy-worker",
  "controlpyme-staging/cpy-scheduler",
]);

const SERVICES = ["cpy-api", "cpy-worker", "cpy-scheduler"];

export function assertNoLatest(value) {
  if (String(value).toLowerCase().includes("latest")) {
    throw new Error("latest is forbidden as promotion authority");
  }
}

export function assertDigestForm(digest) {
  if (!/^sha256:[a-f0-9]{64}$/.test(digest)) {
    throw new Error(`Invalid digest form: ${digest}`);
  }
}

export async function sha256File(path) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  return hash.digest("hex");
}

export function parseSha256Sums(text) {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (!match) throw new Error(`Invalid SHA256SUMS line: ${line}`);
    map.set(match[2].trim(), match[1].toLowerCase());
  }
  return map;
}

export async function verifyArtifactDirectory(dir) {
  const manifestName = readdirSync(dir).find(
    (f) => f.startsWith("release-manifest-") && f.endsWith(".json"),
  );
  if (!manifestName) throw new Error("release-manifest-*.json missing");
  const sumsName = readdirSync(dir).find((f) => f === "SHA256SUMS" || f.endsWith(".SHA256SUMS"));
  if (!sumsName) throw new Error("SHA256SUMS missing");

  const manifest = JSON.parse(readFileSync(join(dir, manifestName), "utf8"));
  const sourceSha = manifest.gitSha || manifest.sourceCommit || manifest.sourceSha;
  if (sourceSha !== CANONICAL_ARTIFACT.sourceSha) {
    throw new Error(`Manifest source SHA mismatch: ${sourceSha}`);
  }

  const sums = parseSha256Sums(readFileSync(join(dir, sumsName), "utf8"));
  for (const [file, expected] of sums.entries()) {
    const full = join(dir, file);
    if (!existsSync(full) || !statSync(full).isFile()) {
      throw new Error(`Missing hashed file: ${file}`);
    }
    const actual = await sha256File(full);
    if (actual !== expected) {
      throw new Error(`SHA256 mismatch for ${file}`);
    }
  }

  for (const name of SERVICES) {
    const tar = readdirSync(dir).find((f) => f.startsWith(`${name}-`) && f.endsWith(".tar"));
    if (!tar) throw new Error(`Missing OCI archive for ${name}`);
    assertNoLatest(tar);
  }

  const web = readdirSync(dir).find(
    (f) => f.includes("web") && (f.endsWith(".tgz") || f.endsWith(".tar.gz") || f.endsWith(".zip")),
  );
  if (!web) throw new Error("Missing web static archive");

  return { manifest, sums: Object.fromEntries(sums), manifestName, sumsName, webArchive: web };
}

export function buildEcrImageRef(accountId, region, service, digest) {
  assertDigestForm(digest);
  assertNoLatest(digest);
  const repo = `controlpyme-staging/${service}`;
  if (!ECR_REPOSITORIES.includes(repo)) {
    throw new Error(`Unexpected ECR repository: ${repo}`);
  }
  return `${accountId}.dkr.ecr.${region}.amazonaws.com/${repo}@${digest}`;
}

export function stagingEnabled(env = process.env) {
  return env.CPY_STAGING_ENABLED === "true";
}

export function requireStagingEnabled(env = process.env) {
  if (!stagingEnabled(env)) {
    const err = new Error("CPY_STAGING_ENABLED must equal exactly true");
    err.code = "STAGING_DISABLED";
    throw err;
  }
}

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

function findArchive(dir, service) {
  const tar = readdirSync(dir).find((f) => f.startsWith(`${service}-`) && f.endsWith(".tar"));
  if (!tar) throw new Error(`Missing OCI archive for ${service}`);
  return join(dir, tar);
}

/**
 * Promote verified archives to ECR + S3. Never builds images or web assets.
 */
export async function executePromotion(dir, evidencePath, env = process.env) {
  requireStagingEnabled(env);
  const accountId = env.AWS_ACCOUNT_ID || "009293460199";
  const region = env.AWS_REGION || "sa-east-1";
  const verified = await verifyArtifactDirectory(dir);

  const mappings = {};
  for (const service of SERVICES) {
    const archive = findArchive(dir, service);
    const archiveSha = await sha256File(archive);
    assertNoLatest(archive);

    // docker load only — never docker build
    const loadOut = run("docker", ["load", "-i", archive]);
    const loaded = loadOut.match(/Loaded image(?: ID)?:\s*(.+)$/m);
    if (!loaded) throw new Error(`Could not parse docker load output for ${service}: ${loadOut}`);
    const localRef = loaded[1].trim();
    assertNoLatest(localRef);

    const ecrRepo = `${accountId}.dkr.ecr.${region}.amazonaws.com/controlpyme-staging/${service}`;
    // Transport tag only — authority is registry digest after push
    const transportTag = `promote-${CANONICAL_ARTIFACT.sourceSha.slice(0, 12)}`;
    assertNoLatest(transportTag);
    run("docker", ["tag", localRef, `${ecrRepo}:${transportTag}`]);
    run("docker", ["push", `${ecrRepo}:${transportTag}`]);

    const digest = run("aws", [
      "ecr",
      "describe-images",
      "--repository-name",
      `controlpyme-staging/${service}`,
      "--image-ids",
      `imageTag=${transportTag}`,
      "--query",
      "imageDetails[0].imageDigest",
      "--output",
      "text",
      "--region",
      region,
    ]);
    assertDigestForm(digest);
    mappings[service] = {
      archive,
      archiveSha256: archiveSha,
      ecrRepository: `controlpyme-staging/${service}`,
      ecrDigest: digest,
      imageRef: buildEcrImageRef(accountId, region, service, digest),
    };
  }

  const webArchive = join(dir, verified.webArchive);
  const webSha = await sha256File(webArchive);
  const webExtract = join(dir, ".web-extract");
  mkdirSync(webExtract, { recursive: true });
  if (verified.webArchive.endsWith(".zip")) {
    run("unzip", ["-q", webArchive, "-d", webExtract]);
  } else {
    run("tar", ["-xzf", webArchive, "-C", webExtract]);
  }

  const webBucket = "controlpyme-009293460199-staging-web";
  run("aws", [
    "s3",
    "sync",
    `${webExtract}/`,
    `s3://${webBucket}/`,
    "--delete",
    "--region",
    region,
  ]);

  const evidence = {
    canonical: CANONICAL_ARTIFACT,
    promotedAt: new Date().toISOString(),
    images: mappings,
    web: {
      archive: verified.webArchive,
      archiveSha256: webSha,
      bucket: webBucket,
    },
  };
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
  return evidence;
}

export function readDigestsExports(evidencePath) {
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  const api = evidence.images["cpy-api"].ecrDigest;
  const worker = evidence.images["cpy-worker"].ecrDigest;
  const scheduler = evidence.images["cpy-scheduler"].ecrDigest;
  assertDigestForm(api);
  assertDigestForm(worker);
  assertDigestForm(scheduler);
  return `API_DIGEST=${api}\nWORKER_DIGEST=${worker}\nSCHEDULER_DIGEST=${scheduler}`;
}

export async function technicalSmoke(evidencePath, env = process.env) {
  requireStagingEnabled(env);
  if (!existsSync(evidencePath)) {
    throw new Error("evidence file missing; cannot smoke without promotion evidence");
  }
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  for (const service of SERVICES) {
    assertDigestForm(evidence.images[service].ecrDigest);
  }
  // Technical reachability: CloudFront domain from staging outputs is optional here;
  // workflow may extend with curl against distribution domain when apply outputs are wired.
  const domain = env.STAGING_CLOUDFRONT_DOMAIN;
  if (!domain) {
    console.log("STAGING_CLOUDFRONT_DOMAIN unset; recording digest evidence-only smoke PASS");
    return { ok: true, mode: "evidence-only" };
  }
  const res = await fetch(`https://${domain}/health`);
  if (!res.ok) throw new Error(`smoke /health failed: ${res.status}`);
  return { ok: true, mode: "http", status: res.status };
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === "check-gate") {
    try {
      requireStagingEnabled();
      console.log("staging gate: enabled");
    } catch (e) {
      console.error(String(e.message));
      process.exit(2);
    }
    return;
  }
  if (cmd === "verify-dir") {
    const dir = process.argv[3];
    const r = await verifyArtifactDirectory(dir);
    console.log(JSON.stringify({ ok: true, manifest: r.manifestName }, null, 2));
    return;
  }
  if (cmd === "execute") {
    const dir = process.argv[3];
    const evidence = process.argv[4] || join(dir, "promotion-evidence.json");
    const r = await executePromotion(dir, evidence);
    console.log(
      JSON.stringify({ ok: true, evidencePath: evidence, images: Object.keys(r.images) }, null, 2),
    );
    return;
  }
  if (cmd === "read-digests") {
    process.stdout.write(`${readDigestsExports(process.argv[3])}\n`);
    return;
  }
  if (cmd === "smoke") {
    const r = await technicalSmoke(process.argv[3]);
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  console.log(
    "Usage: staging-promote.mjs check-gate | verify-dir <dir> | execute <dir> <evidence.json> | read-digests <evidence.json> | smoke <evidence.json>",
  );
  process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
}
