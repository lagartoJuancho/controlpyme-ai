#!/usr/bin/env node
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const infraRoot = join(root, "infra");

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (name === ".terraform" || name === ".tools") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (
      name.endsWith(".tf") ||
      name.endsWith(".json") ||
      name.endsWith(".yml") ||
      name.endsWith(".yaml") ||
      name.endsWith(".md") ||
      name.endsWith(".mjs")
    ) {
      acc.push(full);
    }
  }
  return acc;
}

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
}

const files = walk(infraRoot).concat(
  walk(join(root, ".github/workflows")).filter(
    (f) => f.includes("staging") || f.includes("infra-validate"),
  ),
);

const joined = files.map((f) => readFileSync(f, "utf8")).join("\n");

const forbiddenResourceSnippets = [
  "aws_nat_gateway",
  "aws_eip",
  "aws_secretsmanager_secret",
  "aws_kms_key",
  'scheme\\s*=\\s*"internet-facing"',
  'image\\s*=\\s*".*:latest"',
  ":latest@",
];

for (const snip of forbiddenResourceSnippets) {
  const re = new RegExp(snip, "i");
  if (re.test(joined)) fail(`Forbidden pattern found: ${snip}`);
}

if (!joined.includes("use_lockfile")) fail("missing use_lockfile");
if (!joined.includes("controlpyme-009293460199-staging-tofu-state")) {
  fail("missing state bucket name");
}
if (!joined.includes("controlpyme-009293460199-staging-web")) fail("missing web bucket name");
if (!joined.includes("runtime_enabled")) fail("missing runtime_enabled");
if (!joined.includes("allowed_account_ids")) fail("missing allowed_account_ids");

const stagingVars = readFileSync(join(infraRoot, "staging/variables.tf"), "utf8");
if (!/variable\s+"runtime_enabled"[\s\S]*?default\s*=\s*false/.test(stagingVars)) {
  fail("runtime_enabled must default false");
}
if (!stagingVars.includes("^sha256:[0-9a-f]{64}$")) {
  fail("staging digests must use exact sha256 hex regex");
}

const alb = readFileSync(join(infraRoot, "staging/alb.tf"), "utf8");
if (!/internal\s*=\s*true/.test(alb)) fail("ALB must be internal");

const cf = readFileSync(join(infraRoot, "staging/cloudfront.tf"), "utf8");
if (!cf.includes("aws_cloudfront_vpc_origin") || !cf.includes("vpc_origin_config")) {
  fail("CloudFront must use VPC Origin for API");
}
if (!cf.includes("aws_cloudfront_function") || !cf.includes("api_prefix_rewrite")) {
  fail("CloudFront /api prefix rewrite function missing");
}
if (!cf.includes("function_association") || !cf.includes("viewer-request")) {
  fail("API cache behavior missing viewer-request function association");
}
if (!cf.includes("substring(4)") && !cf.includes("uri.substring(4)")) {
  fail("rewrite must strip /api prefix");
}

const stateBucket = readFileSync(join(infraRoot, "bootstrap-seed/state_bucket.tf"), "utf8");
if (!stateBucket.includes("prevent_destroy")) fail("seed state bucket missing prevent_destroy");
if (!stateBucket.includes('status = "Enabled"')) fail("state versioning must be Enabled");

const webBootstrap = readFileSync(join(infraRoot, "bootstrap/web_bucket.tf"), "utf8");
if (!webBootstrap.includes("prevent_destroy")) fail("bootstrap web bucket missing prevent_destroy");
if (!webBootstrap.includes("block_public_acls       = true")) fail("bootstrap web PAB missing");

const stagingWeb = readFileSync(join(infraRoot, "staging/s3_web.tf"), "utf8");
if (stagingWeb.includes('resource "aws_s3_bucket" "web"')) {
  fail("staging must not create web bucket resource");
}
if (!stagingWeb.includes('data "aws_s3_bucket" "web"')) {
  fail("staging must data-source the bootstrap web bucket");
}

const bootstrapVersions = readFileSync(join(infraRoot, "bootstrap/versions.tf"), "utf8");
if (!bootstrapVersions.includes('backend "s3"')) {
  fail("bootstrap must declare remote s3 backend in source");
}
if (!bootstrapVersions.includes("stacks/bootstrap/controlpyme.tfstate")) {
  fail("bootstrap backend key incorrect");
}

const importMd = readFileSync(join(infraRoot, "bootstrap/IMPORT.md"), "utf8");
if (/tofu import 'aws_iam_/.test(importMd)) {
  fail("IMPORT.md must not present executable invalid import commands");
}
if (!/external prerequisites/i.test(importMd)) {
  fail("IMPORT.md must document external prerequisite strategy");
}

const promote = readFileSync(join(root, "scripts/staging-promote.mjs"), "utf8");
if (promote.includes('mode: "evidence-only"') || promote.includes("mode: 'evidence-only'")) {
  fail("evidence-only smoke PASS path must be removed");
}
if (!promote.includes("CLOUDFRONT_DOMAIN_MISSING")) {
  fail("smoke must fail closed without CloudFront domain");
}
if (!promote.includes("/api/health")) fail("smoke must call /api/health");
if (/includes\(["']<html/.test(promote)) {
  fail("web smoke must not accept generic HTML via includes(<html)");
}
if (!promote.includes("ECR_DIGEST_MISMATCH")) {
  fail("promotion must fail closed when ECR digest != canonical imageManifestDigest");
}
if (!promote.includes("ECS_CURRENT_DEPLOYMENT_FAILURE")) {
  fail("ECS smoke must detect current-deployment task failures");
}
if (/failed:\s*\$\{result\.(stderr|stdout)/.test(promote)) {
  fail("staging-promote must not dump CLI stderr/stdout into errors");
}

const deploy = readFileSync(join(root, ".github/workflows/staging-deploy.yml"), "utf8");
if (!deploy.includes("STAGING_RUNTIME_STARTED_AT")) {
  fail("deploy workflow must record STAGING_RUNTIME_STARTED_AT for ECS smoke window");
}
const foundationIdx = deploy.indexOf("Foundation apply");
const promoteIdx = deploy.indexOf("Promote images and web");
const runtimeIdx = deploy.indexOf("Runtime apply");
const smokeIdx = deploy.indexOf("Technical smoke");
const teardownIdx = deploy.indexOf("Teardown runtime_enabled=false");
const evidenceIdx = deploy.indexOf("Upload durable staging evidence");
if (!(foundationIdx < promoteIdx && promoteIdx < runtimeIdx && runtimeIdx < smokeIdx)) {
  fail("deploy order must be foundation → promote → runtime → smoke");
}
if (!(smokeIdx < teardownIdx && teardownIdx < evidenceIdx)) {
  fail("teardown then evidence upload order incorrect");
}
if (!deploy.includes("if: always()"))
  fail("deploy must use if: always for evidence/teardown paths");
if (!deploy.includes("actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02")) {
  fail("evidence upload must pin upload-artifact SHA");
}
if (!deploy.includes("if-no-files-found: error")) fail("evidence upload must error if missing");

const workflows = [
  "infra-validate.yml",
  "staging-plan.yml",
  "staging-deploy.yml",
  "staging-teardown.yml",
];
for (const wf of workflows) {
  const body = readFileSync(join(root, ".github/workflows", wf), "utf8");
  if (wf !== "infra-validate.yml" && !body.includes("CPY_STAGING_ENABLED")) {
    fail(`${wf} missing CPY_STAGING_ENABLED gate`);
  }
  if (
    (/\bdocker build\b/.test(body) || /\bpnpm build\b/.test(body) || /\bvite build\b/.test(body)) &&
    wf.includes("staging-deploy")
  ) {
    fail(`${wf} must not rebuild artifacts`);
  }
  if (wf === "staging-teardown.yml" && body.includes("aws_s3_bucket.tofu_state")) {
    fail("teardown must not destroy bootstrap state bucket");
  }
}

if (process.exitCode) {
  console.error("Infra invariant verification failed");
  process.exit(process.exitCode);
}
console.log("Infra invariant verification PASS");
