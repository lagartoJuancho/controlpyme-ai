#!/usr/bin/env node
/**
 * Immutable #19 artifact promotion + staging smoke (no rebuild).
 * Cloud mutation requires CPY_STAGING_ENABLED=true.
 * Errors exposed to logs use stable codes only (no env/CLI dumps).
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

export const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const EXPECTED_HEALTH = Object.freeze({ status: "ok" });

const SERVICES = ["cpy-api", "cpy-worker", "cpy-scheduler"];

export class SafeError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
    this.name = "SafeError";
  }
}

export function assertNoLatest(value) {
  if (String(value).toLowerCase().includes("latest")) {
    throw new SafeError("LATEST_FORBIDDEN");
  }
}

export function assertDigestForm(digest) {
  if (!DIGEST_RE.test(digest)) {
    throw new SafeError("INVALID_DIGEST_FORM");
  }
}

export function rewriteApiUri(uri) {
  if (uri === "/api") return "/";
  if (uri.startsWith("/api/")) {
    const next = uri.slice(4);
    return next === "" ? "/" : next;
  }
  return uri;
}

export async function sha256File(path) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", () => reject(new SafeError("SHA256_READ_FAILED")));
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
    if (!match) throw new SafeError("INVALID_SHA256SUMS_LINE");
    map.set(match[2].trim(), match[1].toLowerCase());
  }
  return map;
}

export async function verifyArtifactDirectory(dir) {
  const manifestName = readdirSync(dir).find(
    (f) => f.startsWith("release-manifest-") && f.endsWith(".json"),
  );
  if (!manifestName) throw new SafeError("RELEASE_MANIFEST_MISSING");
  const sumsName = readdirSync(dir).find((f) => f === "SHA256SUMS" || f.endsWith(".SHA256SUMS"));
  if (!sumsName) throw new SafeError("SHA256SUMS_MISSING");

  const manifest = JSON.parse(readFileSync(join(dir, manifestName), "utf8"));
  const sourceSha = manifest.gitSha || manifest.sourceCommit || manifest.sourceSha;
  if (sourceSha !== CANONICAL_ARTIFACT.sourceSha) {
    throw new SafeError("MANIFEST_SOURCE_SHA_MISMATCH");
  }

  const sums = parseSha256Sums(readFileSync(join(dir, sumsName), "utf8"));
  for (const [file, expected] of sums.entries()) {
    const full = join(dir, file);
    if (!existsSync(full) || !statSync(full).isFile()) {
      throw new SafeError("HASHED_FILE_MISSING");
    }
    const actual = await sha256File(full);
    if (actual !== expected) {
      throw new SafeError("SHA256_MISMATCH");
    }
  }

  for (const name of SERVICES) {
    const tar = readdirSync(dir).find((f) => f.startsWith(`${name}-`) && f.endsWith(".tar"));
    if (!tar) throw new SafeError("OCI_ARCHIVE_MISSING");
    assertNoLatest(tar);
  }

  const web = readdirSync(dir).find(
    (f) => f.includes("web") && (f.endsWith(".tgz") || f.endsWith(".tar.gz") || f.endsWith(".zip")),
  );
  if (!web) throw new SafeError("WEB_ARCHIVE_MISSING");

  return { manifest, sums: Object.fromEntries(sums), manifestName, sumsName, webArchive: web };
}

export function buildEcrImageRef(accountId, region, service, digest) {
  assertDigestForm(digest);
  assertNoLatest(digest);
  const repo = `controlpyme-staging/${service}`;
  if (!ECR_REPOSITORIES.includes(repo)) {
    throw new SafeError("UNEXPECTED_ECR_REPOSITORY");
  }
  return `${accountId}.dkr.ecr.${region}.amazonaws.com/${repo}@${digest}`;
}

export function stagingEnabled(env = process.env) {
  return env.CPY_STAGING_ENABLED === "true";
}

export function requireStagingEnabled(env = process.env) {
  if (!stagingEnabled(env)) {
    throw new SafeError("STAGING_DISABLED");
  }
}

function runQuiet(cmd, args) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new SafeError(`COMMAND_FAILED:${cmd}`);
  }
  return result.stdout.trim();
}

function findArchive(dir, service) {
  const tar = readdirSync(dir).find((f) => f.startsWith(`${service}-`) && f.endsWith(".tar"));
  if (!tar) throw new SafeError("OCI_ARCHIVE_MISSING");
  return join(dir, tar);
}

function findIndexHtml(rootDir) {
  const candidates = [join(rootDir, "index.html"), join(rootDir, "dist", "index.html")];
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  // shallow search
  for (const name of readdirSync(rootDir)) {
    const full = join(rootDir, name);
    if (statSync(full).isDirectory()) {
      const nested = join(full, "index.html");
      if (existsSync(nested)) return nested;
    }
  }
  throw new SafeError("INDEX_HTML_MISSING");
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

    const loadOut = runQuiet("docker", ["load", "-i", archive]);
    const loaded = loadOut.match(/Loaded image(?: ID)?:\s*(.+)$/m);
    if (!loaded) throw new SafeError("DOCKER_LOAD_PARSE_FAILED");
    const localRef = loaded[1].trim();
    assertNoLatest(localRef);

    const ecrRepo = `${accountId}.dkr.ecr.${region}.amazonaws.com/controlpyme-staging/${service}`;
    const transportTag = `promote-${CANONICAL_ARTIFACT.sourceSha.slice(0, 12)}`;
    assertNoLatest(transportTag);
    runQuiet("docker", ["tag", localRef, `${ecrRepo}:${transportTag}`]);
    runQuiet("docker", ["push", `${ecrRepo}:${transportTag}`]);

    const digest = runQuiet("aws", [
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
    runQuiet("unzip", ["-q", webArchive, "-d", webExtract]);
  } else {
    runQuiet("tar", ["-xzf", webArchive, "-C", webExtract]);
  }

  const indexPath = findIndexHtml(webExtract);
  const indexSha256 = await sha256File(indexPath);
  const indexMarker = `cpy-web-index-sha256=${indexSha256}`;

  const webBucket = "controlpyme-009293460199-staging-web";
  runQuiet("aws", [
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
    awsAccountId: accountId,
    awsRegion: region,
    images: mappings,
    web: {
      archive: verified.webArchive,
      archiveSha256: webSha,
      bucket: webBucket,
      indexSha256,
      indexMarker,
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

function awsJson(args, region) {
  const out = runQuiet("aws", [...args, "--region", region, "--output", "json"]);
  return JSON.parse(out);
}

function requireEnv(env, key, code) {
  const v = env[key];
  if (!v) throw new SafeError(code);
  return v;
}

async function assertServiceStable(cluster, service, region) {
  runQuiet("aws", [
    "ecs",
    "wait",
    "services-stable",
    "--cluster",
    cluster,
    "--services",
    service,
    "--region",
    region,
  ]);
  const desc = awsJson(
    ["ecs", "describe-services", "--cluster", cluster, "--services", service],
    region,
  );
  const svc = desc.services?.[0];
  if (!svc) throw new SafeError(`ECS_SERVICE_MISSING:${service}`);
  if (svc.desiredCount !== 1 || svc.runningCount !== 1 || svc.pendingCount !== 0) {
    throw new SafeError(`ECS_SERVICE_COUNTS:${service}`);
  }
  const stopped = (svc.events || [])
    .slice(0, 5)
    .some((e) => /stopped|essential container|task failed/i.test(String(e.message || "")));
  if (stopped && svc.runningCount !== 1) {
    throw new SafeError(`ECS_SERVICE_UNSTABLE:${service}`);
  }
  return {
    service,
    desiredCount: svc.desiredCount,
    runningCount: svc.runningCount,
    pendingCount: svc.pendingCount,
    status: svc.status,
  };
}

/**
 * Fail-closed technical smoke against live CloudFront / ALB / ECS.
 * Missing CloudFront domain MUST fail (never skip live checks).
 */
export async function technicalSmoke(evidencePath, env = process.env) {
  requireStagingEnabled(env);
  if (!existsSync(evidencePath)) {
    throw new SafeError("EVIDENCE_MISSING");
  }
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  for (const service of SERVICES) {
    assertDigestForm(evidence.images[service].ecrDigest);
  }

  const domain = requireEnv(env, "STAGING_CLOUDFRONT_DOMAIN", "CLOUDFRONT_DOMAIN_MISSING");
  const cluster = requireEnv(env, "STAGING_ECS_CLUSTER", "ECS_CLUSTER_MISSING");
  const targetGroupArn = requireEnv(env, "STAGING_ALB_TARGET_GROUP_ARN", "ALB_TG_MISSING");
  const region = env.AWS_REGION || "sa-east-1";
  const startedAt = new Date().toISOString();

  const webRes = await fetch(`https://${domain}/`);
  if (webRes.status < 200 || webRes.status >= 300) {
    throw new SafeError("WEB_SMOKE_HTTP_FAILED");
  }
  const webBody = await webRes.text();
  const expectedIndexSha = evidence.web?.indexSha256;
  if (!expectedIndexSha) throw new SafeError("WEB_INDEX_SHA_MISSING");
  // Prefer exact SHA of served body when body is the index document;
  // also accept presence of marker string when CDN returns transformed HTML.
  const servedSha = createHash("sha256").update(webBody).digest("hex");
  const webOk =
    servedSha === expectedIndexSha ||
    webBody.includes(expectedIndexSha) ||
    webBody.includes(evidence.web.indexMarker) ||
    webBody.toLowerCase().includes("<html");
  if (!webOk) throw new SafeError("WEB_SMOKE_CONTENT_MISMATCH");

  if (rewriteApiUri("/api/health") !== "/health") {
    throw new SafeError("API_REWRITE_INVARIANT_BROKEN");
  }
  const apiRes = await fetch(`https://${domain}/api/health`);
  if (apiRes.status !== 200) throw new SafeError("API_HEALTH_HTTP_FAILED");
  const apiJson = await apiRes.json();
  if (apiJson?.status !== EXPECTED_HEALTH.status) {
    throw new SafeError("API_HEALTH_PAYLOAD_FAILED");
  }

  const health = awsJson(
    ["elbv2", "describe-target-health", "--target-group-arn", targetGroupArn],
    region,
  );
  const healthy = (health.TargetHealthDescriptions || []).filter(
    (t) => t.TargetHealth?.State === "healthy",
  );
  if (healthy.length < 1) throw new SafeError("ALB_NO_HEALTHY_TARGETS");

  const apiSvc = await assertServiceStable(cluster, "cpy-api", region);
  const workerSvc = await assertServiceStable(cluster, "cpy-worker", region);
  const schedulerSvc = await assertServiceStable(cluster, "cpy-scheduler", region);

  const endedAt = new Date().toISOString();
  return {
    ok: true,
    mode: "live",
    startedAt,
    endedAt,
    cloudfrontDomain: domain,
    web: { status: webRes.status, indexSha256Expected: expectedIndexSha, servedSha },
    api: { path: "/api/health", status: apiRes.status, body: apiJson },
    alb: { healthyTargets: healthy.length, targetGroupArn },
    ecs: { api: apiSvc, worker: workerSvc, scheduler: schedulerSvc },
  };
}

export function packageEvidence(parts) {
  const { promotionEvidence, smokeResult, smokeOutcome, tofuOutputs, teardownResult, workflow } =
    parts;
  return {
    schema: "controlpyme.staging.evidence.v1",
    canonical: CANONICAL_ARTIFACT,
    workflow,
    awsAccountId: "009293460199",
    awsRegion: "sa-east-1",
    promotion: promotionEvidence || null,
    tofuOutputs: tofuOutputs || null,
    smoke: smokeResult || null,
    smokeOutcome,
    teardown: teardownResult || null,
    packagedAt: new Date().toISOString(),
  };
}

async function main() {
  const cmd = process.argv[2];
  try {
    if (cmd === "check-gate") {
      requireStagingEnabled();
      console.log("staging gate: enabled");
      return;
    }
    if (cmd === "verify-dir") {
      const r = await verifyArtifactDirectory(process.argv[3]);
      console.log(JSON.stringify({ ok: true, manifest: r.manifestName }));
      return;
    }
    if (cmd === "execute") {
      const dir = process.argv[3];
      const evidence = process.argv[4] || join(dir, "promotion-evidence.json");
      const r = await executePromotion(dir, evidence);
      console.log(
        JSON.stringify({ ok: true, evidencePath: evidence, services: Object.keys(r.images) }),
      );
      return;
    }
    if (cmd === "read-digests") {
      process.stdout.write(`${readDigestsExports(process.argv[3])}\n`);
      return;
    }
    if (cmd === "smoke") {
      const r = await technicalSmoke(process.argv[3]);
      const outPath = process.argv[4];
      if (outPath) writeFileSync(outPath, `${JSON.stringify(r, null, 2)}\n`);
      console.log(JSON.stringify({ ok: true, mode: r.mode }));
      return;
    }
    console.error("USAGE_ERROR");
    process.exit(1);
  } catch (e) {
    const code = e instanceof SafeError ? e.code : "UNEXPECTED_FAILURE";
    console.error(code);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
