#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const policyDir = join(root, "infra/bootstrap/policies");

const FORBIDDEN_ALLOW_ACTIONS = [
  "*",
  "iam:CreateRole",
  "iam:PutRolePolicy",
  "iam:AttachRolePolicy",
  "iam:CreatePolicy",
  "iam:CreatePolicyVersion",
  "iam:CreateServiceLinkedRole",
  "iam:UpdateAssumeRolePolicy",
  "iam:DeleteRole",
  "iam:DetachRolePolicy",
  "ec2:CreateNatGateway",
  "ec2:AllocateAddress",
  "s3:DeleteObjectVersion",
  "s3:DeleteBucket",
  "s3:PutBucketPublicAccessBlock",
  "s3:PutBucketOwnershipControls",
  "s3:PutEncryptionConfiguration",
  "s3:PutBucketVersioning",
  "logs:PutLogEvents",
];

const FORBIDDEN_PREFIXES = ["rds:", "sqs:", "bedrock:", "organizations:", "sso:"];
const FORBIDDEN_ALLOW_EXACT = ["secretsmanager:CreateSecret", "kms:CreateKey"];

const STATE_KEYS = [
  "arn:aws:s3:::controlpyme-009293460199-staging-tofu-state/stacks/staging/controlpyme.tfstate",
  "arn:aws:s3:::controlpyme-009293460199-staging-tofu-state/stacks/staging/controlpyme.tfstate.tflock",
];

const PASS_ROLE_ARNS = [
  "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsExecutionRole",
  "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsTaskRole",
];

function minifySize(doc) {
  return JSON.stringify(doc).length;
}

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
}

function actionsOf(stmt) {
  return Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
}

function main() {
  const files = readdirSync(policyDir).filter((f) => f.endsWith("Policy.json"));
  if (files.length < 4) fail(`expected >=4 policy files, found ${files.length}`);

  const sizes = {};

  for (const file of files) {
    const raw = readFileSync(join(policyDir, file), "utf8");
    const doc = JSON.parse(raw);
    const size = minifySize(doc);
    const key = file
      .replace("ControlPymeGitHubStaging", "")
      .replace("Policy.json", "")
      .toLowerCase();
    sizes[key] = size;
    console.log(`${file}: ${size} chars`);
    if (size > 6144) fail(`${file} exceeds 6144 (${size})`);

    for (const stmt of doc.Statement || []) {
      const actions = actionsOf(stmt);
      if (stmt.Effect === "Allow") {
        for (const action of actions) {
          if (FORBIDDEN_ALLOW_ACTIONS.includes(action)) {
            fail(`${file} Sid=${stmt.Sid} allows forbidden ${action}`);
          }
          if (FORBIDDEN_ALLOW_EXACT.includes(action)) {
            fail(`${file} Sid=${stmt.Sid} allows forbidden ${action}`);
          }
          for (const prefix of FORBIDDEN_PREFIXES) {
            if (String(action).startsWith(prefix) || action === `${prefix}*`) {
              fail(`${file} Sid=${stmt.Sid} allows ${action}`);
            }
          }
        }
      }

      if (actions.includes("iam:PassRole")) {
        const resources = Array.isArray(stmt.Resource) ? stmt.Resource : [stmt.Resource];
        if (resources.includes("*") || resources.some((r) => String(r).includes("*"))) {
          fail(`${file} PassRole uses wildcard resource`);
        }
        for (const arn of PASS_ROLE_ARNS) {
          if (!resources.includes(arn)) fail(`${file} PassRole missing ${arn}`);
        }
        const passed = stmt.Condition?.StringEquals?.["iam:PassedToService"];
        if (passed !== "ecs-tasks.amazonaws.com") {
          fail(`${file} PassRole missing PassedToService=ecs-tasks.amazonaws.com`);
        }
      }
      if (actions.includes("elasticloadbalancing:CreateLoadBalancer") && stmt.Effect === "Allow") {
        if (stmt.Condition?.StringEquals?.["elasticloadbalancing:Scheme"] !== "internal") {
          fail(`${file} CreateLoadBalancer Allow must require Scheme=internal`);
        }
      }
      if (
        stmt.Effect === "Allow" &&
        actions.some((a) => a === "s3:PutBucketAcl" || a === "s3:PutObjectAcl")
      ) {
        fail(`${file} must not Allow public ACL APIs`);
      }
    }
  }

  const state = JSON.parse(
    readFileSync(join(policyDir, "ControlPymeGitHubStagingStatePolicy.json"), "utf8"),
  );
  const deleteStmt = state.Statement.find((s) => actionsOf(s).includes("s3:DeleteObject"));
  if (!deleteStmt) fail("state policy missing DeleteObject");
  const resources = Array.isArray(deleteStmt.Resource)
    ? deleteStmt.Resource
    : [deleteStmt.Resource];
  for (const key of STATE_KEYS) {
    if (!resources.includes(key)) fail(`state DeleteObject missing ${key}`);
  }
  if (resources.some((r) => !STATE_KEYS.includes(r))) {
    fail("state DeleteObject includes unexpected resources");
  }

  const network = JSON.parse(
    readFileSync(join(policyDir, "ControlPymeGitHubStagingNetworkPolicy.json"), "utf8"),
  );
  const denyNat = network.Statement.find((s) => s.Sid === "DenyNatAndEip");
  if (!denyNat || denyNat.Effect !== "Deny") fail("missing DenyNatAndEip");

  writeFileSync(join(policyDir, "sizes.json"), `${JSON.stringify(sizes, null, 2)}\n`);

  if (process.exitCode) {
    console.error("Policy invariant verification failed");
    process.exit(process.exitCode);
  }
  console.log("Policy invariant verification PASS");
}

main();
