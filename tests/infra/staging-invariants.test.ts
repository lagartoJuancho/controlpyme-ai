import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CANONICAL_ARTIFACT,
  assertDigestForm,
  assertNoLatest,
  buildEcrImageRef,
  stagingEnabled,
  requireStagingEnabled,
} from "../../scripts/staging-promote.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function read(relativePath: string): string {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function policySize(name: string): number {
  const doc = JSON.parse(read(`infra/bootstrap/policies/${name}`));
  return JSON.stringify(doc).length;
}

describe("staging infra invariants", () => {
  it("pins OpenTofu and AWS provider without floating versions", () => {
    expect(read(".opentofu-version").trim()).toBe("1.10.6");
    for (const stack of ["bootstrap", "staging"]) {
      const versions = read(`infra/${stack}/versions.tf`);
      expect(versions).toMatch(/required_version\s*=\s*"= 1\.10\.6"/);
      expect(versions).toMatch(/version\s*=\s*"= 5\.100\.0"/);
      expect(existsSync(join(repoRoot, `infra/${stack}/.terraform.lock.hcl`))).toBe(true);
    }
  });

  it("uses native S3 locking and exact state key", () => {
    const staging = read("infra/staging/versions.tf");
    expect(staging).toContain("use_lockfile = true");
    expect(staging).toContain('key          = "stacks/staging/controlpyme.tfstate"');
    expect(staging).toContain("controlpyme-009293460199-staging-tofu-state");
    expect(staging).not.toMatch(/dynamodb/i);
  });

  it("defaults runtime_enabled to false (Option D)", () => {
    expect(read("infra/staging/variables.tf")).toMatch(
      /variable\s+"runtime_enabled"[\s\S]*?default\s*=\s*false/,
    );
  });

  it("forbids NAT, EIP, Secrets Manager, and customer KMS resources", () => {
    const tf = ["network.tf", "alb.tf", "ecs.tf", "cloudfront.tf", "s3_web.tf", "ecr.tf", "logs.tf"]
      .map((f) => read(`infra/staging/${f}`))
      .join("\n");
    expect(tf).not.toMatch(/aws_nat_gateway/);
    expect(tf).not.toMatch(/aws_eip\b/);
    expect(tf).not.toMatch(/aws_secretsmanager/);
    expect(tf).not.toMatch(/aws_kms_key/);
  });

  it("keeps ALB internal and CloudFront API via VPC Origin", () => {
    expect(read("infra/staging/alb.tf")).toMatch(/internal\s*=\s*true/);
    const cf = read("infra/staging/cloudfront.tf");
    expect(cf).toContain("aws_cloudfront_vpc_origin");
    expect(cf).toContain("vpc_origin_config");
  });

  it("blocks public access on state and web buckets", () => {
    for (const path of ["infra/bootstrap/state_bucket.tf", "infra/staging/s3_web.tf"]) {
      const body = read(path);
      expect(body).toContain("block_public_acls       = true");
      expect(body).toContain("block_public_policy     = true");
      expect(body).toContain("ignore_public_acls      = true");
      expect(body).toContain("restrict_public_buckets = true");
    }
    expect(read("infra/bootstrap/state_bucket.tf")).toContain("prevent_destroy");
    expect(read("infra/bootstrap/state_bucket.tf")).toContain('status = "Enabled"');
  });

  it("requires digest-form images and rejects latest", () => {
    expect(read("infra/staging/variables.tf")).toContain('startswith(v, "sha256:")');
    expect(read("infra/staging/locals.tf")).toContain("@${var.image_digests");
    expect(() => assertNoLatest("foo:latest")).toThrow(/latest/);
    expect(() => assertDigestForm("sha256:dead")).toThrow();
    assertDigestForm(`sha256:${"a".repeat(64)}`);
  });

  it("scopes ECR repositories and PassRole ARNs", () => {
    const workload = read("infra/bootstrap/policies/ControlPymeGitHubStagingWorkloadPolicy.json");
    expect(workload).toContain("controlpyme-staging/cpy-api");
    expect(workload).toContain("controlpyme-staging/cpy-worker");
    expect(workload).toContain("controlpyme-staging/cpy-scheduler");
    expect(workload).toContain(
      "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsExecutionRole",
    );
    expect(workload).toContain(
      "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsTaskRole",
    );
    expect(workload).toContain("ecs-tasks.amazonaws.com");
    expect(workload).not.toMatch(/iam:CreateRole|iam:AttachRolePolicy|iam:PutRolePolicy/);
    expect(workload).not.toContain("ecs:ExecuteCommand");
  });

  it("keeps state DeleteObject on exact keys only and never DeleteObjectVersion", () => {
    const state = JSON.parse(
      read("infra/bootstrap/policies/ControlPymeGitHubStagingStatePolicy.json"),
    );
    const stmt = state.Statement.find(
      (s: { Sid?: string }) => s.Sid === "StateObjectReadWriteDelete",
    );
    expect(stmt.Action).toEqual(expect.arrayContaining(["s3:DeleteObject"]));
    expect(stmt.Resource).toEqual([
      "arn:aws:s3:::controlpyme-009293460199-staging-tofu-state/stacks/staging/controlpyme.tfstate",
      "arn:aws:s3:::controlpyme-009293460199-staging-tofu-state/stacks/staging/controlpyme.tfstate.tflock",
    ]);
    const raw = read("infra/bootstrap/policies/ControlPymeGitHubStagingStatePolicy.json");
    expect(raw).not.toContain("s3:DeleteObjectVersion");
    expect(raw).not.toContain("s3:DeleteBucket");
  });

  it("keeps managed policies within the 6144 character limit", () => {
    const sizes = {
      state: policySize("ControlPymeGitHubStagingStatePolicy.json"),
      network: policySize("ControlPymeGitHubStagingNetworkPolicy.json"),
      edge: policySize("ControlPymeGitHubStagingEdgePolicy.json"),
      workload: policySize("ControlPymeGitHubStagingWorkloadPolicy.json"),
    };
    for (const [name, size] of Object.entries(sizes)) {
      expect(size, name).toBeLessThanOrEqual(6144);
    }
  });

  it("defaults attach_github_deploy_policies to false", () => {
    expect(read("infra/bootstrap/variables.tf")).toMatch(
      /variable\s+"attach_github_deploy_policies"[\s\S]*?default\s*=\s*false/,
    );
  });

  it("fail-closes staging workflows without CPY_STAGING_ENABLED=true", () => {
    for (const wf of ["staging-plan.yml", "staging-deploy.yml", "staging-teardown.yml"]) {
      const body = read(`.github/workflows/${wf}`);
      expect(body).toContain("CPY_STAGING_ENABLED");
      expect(body).toMatch(/enabled=false/);
      expect(body).toContain("workflow_dispatch");
    }
    expect(stagingEnabled({})).toBe(false);
    expect(stagingEnabled({ CPY_STAGING_ENABLED: "true" })).toBe(true);
    expect(() => requireStagingEnabled({})).toThrow(/CPY_STAGING_ENABLED/);
  });

  it("staging deploy verifies canonical artifact identity and does not rebuild", () => {
    const deploy = read(".github/workflows/staging-deploy.yml");
    expect(deploy).toContain(CANONICAL_ARTIFACT.artifactId);
    expect(deploy).toContain(CANONICAL_ARTIFACT.sourceSha);
    expect(deploy).toContain("verify-dir");
    expect(deploy).not.toMatch(/docker build|pnpm build|vite build|artifacts:build/);
    expect(deploy).toContain("runtime_enabled=false");
  });

  it("teardown cannot touch bootstrap backend/IAM resources", () => {
    const teardown = read(".github/workflows/staging-teardown.yml");
    expect(teardown).toContain("runtime_enabled=false");
    expect(teardown).toContain("never destroy bootstrap");
    expect(teardown).not.toContain("infra/bootstrap");
    expect(teardown).not.toMatch(/tofu destroy/);
  });

  it("canonical promotion helpers reject mutable authority", () => {
    expect(
      buildEcrImageRef("009293460199", "sa-east-1", "cpy-api", `sha256:${"b".repeat(64)}`),
    ).toContain("@sha256:");
    expect(() =>
      buildEcrImageRef("009293460199", "sa-east-1", "cpy-other", `sha256:${"b".repeat(64)}`),
    ).toThrow(/Unexpected ECR/);
  });

  it("runs policy and infra invariant scripts successfully", () => {
    for (const script of ["scripts/infra-policy-verify.mjs", "scripts/infra-invariants.mjs"]) {
      const result = spawnSync(process.execPath, [join(repoRoot, script)], {
        cwd: repoRoot,
        encoding: "utf8",
      });
      expect(result.status, `${script}\n${result.stdout}\n${result.stderr}`).toBe(0);
    }
  });

  it("ECR tag mutability is IMMUTABLE", () => {
    expect(read("infra/staging/ecr.tf")).toContain('image_tag_mutability = "IMMUTABLE"');
  });
});
