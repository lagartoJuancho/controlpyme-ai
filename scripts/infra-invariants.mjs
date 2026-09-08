#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const infraRoot = join(root, "infra");

function walk(dir, acc = []) {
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
if (!joined.includes("controlpyme-009293460199-staging-tofu-state"))
  fail("missing state bucket name");
if (!joined.includes("controlpyme-009293460199-staging-web")) fail("missing web bucket name");
if (!joined.includes("runtime_enabled")) fail("missing runtime_enabled");

const stagingVars = readFileSync(join(infraRoot, "staging/variables.tf"), "utf8");
if (!/variable\s+"runtime_enabled"[\s\S]*?default\s*=\s*false/.test(stagingVars)) {
  fail("runtime_enabled must default false");
}

const alb = readFileSync(join(infraRoot, "staging/alb.tf"), "utf8");
if (!/internal\s*=\s*true/.test(alb)) fail("ALB must be internal");

const cf = readFileSync(join(infraRoot, "staging/cloudfront.tf"), "utf8");
if (!cf.includes("aws_cloudfront_vpc_origin") || !cf.includes("vpc_origin_config")) {
  fail("CloudFront must use VPC Origin for API");
}

const stateBucket = readFileSync(join(infraRoot, "bootstrap/state_bucket.tf"), "utf8");
if (!stateBucket.includes("prevent_destroy")) fail("state bucket missing prevent_destroy");
if (!stateBucket.includes('status = "Enabled"')) fail("state versioning must be Enabled");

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
  if (wf === "staging-deploy.yml" && !body.includes("runtime_enabled=false")) {
    fail("deploy workflow must teardown to runtime_enabled=false");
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
