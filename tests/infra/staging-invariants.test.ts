import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CANONICAL_ARTIFACT,
  DIGEST_RE,
  SafeError,
  assertDigestForm,
  assertNoLatest,
  buildEcrImageRef,
  rewriteApiUri,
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
    for (const stack of ["bootstrap-seed", "bootstrap", "staging"]) {
      const versions = read(`infra/${stack}/versions.tf`);
      expect(versions).toMatch(/required_version\s*=\s*"= 1\.10\.6"/);
      expect(versions).toMatch(/version\s*=\s*"= 5\.100\.0"/);
      expect(existsSync(join(repoRoot, `infra/${stack}/.terraform.lock.hcl`))).toBe(true);
    }
  });

  it("locks providers to the approved account and region", () => {
    for (const stack of ["bootstrap-seed", "bootstrap", "staging"]) {
      expect(read(`infra/${stack}/providers.tf`)).toContain(
        'allowed_account_ids = ["009293460199"]',
      );
      expect(read(`infra/${stack}/variables.tf`)).toMatch(
        /aws_region[\s\S]*?condition\s*=\s*var\.aws_region\s*==\s*"sa-east-1"/,
      );
    }
  });

  it("uses deterministic bootstrap-seed then remote bootstrap backend", () => {
    expect(read("infra/bootstrap-seed/state_bucket.tf")).toContain("prevent_destroy");
    expect(read("infra/bootstrap/versions.tf")).toContain('backend "s3"');
    expect(read("infra/bootstrap/versions.tf")).toContain("stacks/bootstrap/controlpyme.tfstate");
    expect(read("infra/bootstrap/backend.tf")).not.toMatch(/uncomment/i);
    expect(read("infra/staging/versions.tf")).toContain("use_lockfile = true");
  });

  it("keeps OIDC/role as external data prerequisites without invalid import commands", () => {
    expect(read("infra/bootstrap/iam_external.tf")).toContain("data");
    expect(read("infra/bootstrap/IMPORT.md")).toMatch(/external prerequisites/i);
    expect(read("infra/bootstrap/IMPORT.md")).toMatch(/invalid/i);
    expect(read("infra/bootstrap/IMPORT.md")).not.toContain(
      "tofu import 'aws_iam_openid_connect_provider.github'",
    );
    expect(read("infra/bootstrap/IMPORT.md")).not.toContain(
      "tofu import 'aws_iam_role.github_deploy'",
    );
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

  it("keeps ALB internal and CloudFront API via VPC Origin with /api rewrite", () => {
    expect(read("infra/staging/alb.tf")).toMatch(/internal\s*=\s*true/);
    const cf = read("infra/staging/cloudfront.tf");
    expect(cf).toContain("aws_cloudfront_vpc_origin");
    expect(cf).toContain("aws_cloudfront_function");
    expect(cf).toContain("local.api_rewrite_function_name");
    expect(read("infra/staging/locals.tf")).toContain("controlpyme-staging-api-prefix-rewrite");
    expect(cf).toContain("function_association");
    expect(cf).toContain("viewer-request");
    expect(rewriteApiUri("/api/health")).toBe("/health");
    expect(rewriteApiUri("/api/ready")).toBe("/ready");
    expect(rewriteApiUri("/api")).toBe("/");
  });

  it("owns web PAB in bootstrap and prevents GitHub from disabling it", () => {
    const web = read("infra/bootstrap/web_bucket.tf");
    expect(web).toContain("prevent_destroy");
    expect(web).toContain("block_public_acls       = true");
    expect(read("infra/staging/s3_web.tf")).toContain('data "aws_s3_bucket" "web"');
    expect(read("infra/staging/s3_web.tf")).not.toContain('resource "aws_s3_bucket" "web"');
    const edge = read("infra/bootstrap/policies/ControlPymeGitHubStagingEdgePolicy.json");
    expect(edge).toContain("DenyWebSecurityBoundaryMutation");
    const edgeDoc = JSON.parse(edge);
    for (const stmt of edgeDoc.Statement) {
      const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
      if (stmt.Effect === "Allow") {
        expect(actions).not.toContain("s3:PutBucketPublicAccessBlock");
        expect(actions).not.toContain("s3:DeleteBucket");
        expect(actions).not.toContain("s3:PutBucketOwnershipControls");
        expect(actions).not.toContain("s3:PutEncryptionConfiguration");
        expect(actions).not.toContain("s3:PutBucketVersioning");
      }
    }
  });

  it("requires exact lowercase sha256 digests and rejects malformed values", () => {
    expect(read("infra/staging/variables.tf")).toContain("^sha256:[0-9a-f]{64}$");
    expect(DIGEST_RE.test(`sha256:${"a".repeat(64)}`)).toBe(true);
    expect(() => assertDigestForm("sha256:x")).toThrow(SafeError);
    expect(() => assertDigestForm(`sha256:${"a".repeat(63)}`)).toThrow(SafeError);
    expect(() => assertDigestForm(`sha256:${"a".repeat(65)}`)).toThrow(SafeError);
    expect(() => assertDigestForm(`sha256:${"A".repeat(64)}`)).toThrow(SafeError);
    expect(() => assertDigestForm(`sha256:${"g".repeat(64)}`)).toThrow(SafeError);
    expect(() => assertDigestForm(`${"a".repeat(64)}`)).toThrow(SafeError);
    expect(() => assertNoLatest("foo:latest")).toThrow(/LATEST_FORBIDDEN/);
  });

  it("rejects partial digest sets when runtime is enabled via HCL validation text", () => {
    const vars = read("infra/staging/variables.tf");
    expect(vars).toContain("no partial set");
    expect(vars).toMatch(/length\(\[for v in[\s\S]*\]\) == 3/);
  });

  it("scopes ECR repositories and PassRole ARNs", () => {
    const workload = read("infra/bootstrap/policies/ControlPymeGitHubStagingWorkloadPolicy.json");
    expect(workload).toContain("controlpyme-staging/cpy-api");
    expect(workload).toContain(
      "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsExecutionRole",
    );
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
    expect(read("infra/bootstrap/policies/ControlPymeGitHubStagingStatePolicy.json")).not.toContain(
      "s3:DeleteObjectVersion",
    );
  });

  it("keeps managed policies within the 6144 character limit", () => {
    for (const name of [
      "ControlPymeGitHubStagingStatePolicy.json",
      "ControlPymeGitHubStagingNetworkPolicy.json",
      "ControlPymeGitHubStagingEdgePolicy.json",
      "ControlPymeGitHubStagingWorkloadPolicy.json",
    ]) {
      expect(policySize(name), name).toBeLessThanOrEqual(6144);
    }
  });

  it("fail-closes staging workflows without CPY_STAGING_ENABLED=true", () => {
    for (const wf of ["staging-plan.yml", "staging-deploy.yml", "staging-teardown.yml"]) {
      expect(read(`.github/workflows/${wf}`)).toContain("CPY_STAGING_ENABLED");
    }
    expect(stagingEnabled({})).toBe(false);
    expect(() => requireStagingEnabled({})).toThrow(/STAGING_DISABLED/);
  });

  it("orders foundation before promotion before runtime and uploads durable evidence", () => {
    const deploy = read(".github/workflows/staging-deploy.yml");
    expect(deploy.indexOf("Foundation apply")).toBeLessThan(deploy.indexOf("Promote images"));
    expect(deploy.indexOf("Promote images")).toBeLessThan(deploy.indexOf("Runtime apply"));
    expect(deploy.indexOf("Runtime apply")).toBeLessThan(deploy.indexOf("Technical smoke"));
    expect(deploy.indexOf("Technical smoke")).toBeLessThan(
      deploy.indexOf("Teardown to canonical resting state"),
    );
    expect(deploy.indexOf("Teardown to canonical resting state")).toBeLessThan(
      deploy.indexOf("Post-teardown convergence plan"),
    );
    expect(deploy).toContain(CANONICAL_ARTIFACT.artifactId);
    expect(deploy).not.toMatch(/\bdocker build\b|\bpnpm build\b|\bvite build\b/);
    expect(deploy).toContain("actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02");
    expect(deploy).toContain("if-no-files-found: error");
    expect(deploy).toContain("TEARDOWN_FAILED");
    expect(deploy).toContain("SMOKE_FAILED");
    expect(deploy).toContain("CONVERGENCE_FAILED");
  });

  it("serializes staging workflows on one concurrency group", () => {
    for (const wf of ["staging-plan.yml", "staging-deploy.yml", "staging-teardown.yml"]) {
      const body = read(`.github/workflows/${wf}`);
      expect(body).toContain("group: controlpyme-staging-sa-east-1");
      expect(body).toContain("cancel-in-progress: false");
      expect(body).toContain('image_digests={api="",worker="",scheduler=""}');
    }
  });

  it("removes unused ECR BatchDeleteImage from workload policy", () => {
    expect(
      read("infra/bootstrap/policies/ControlPymeGitHubStagingWorkloadPolicy.json"),
    ).not.toContain("ecr:BatchDeleteImage");
  });

  it("removes digest-only smoke PASS and requires live /api/health checks", () => {
    const promote = read("scripts/staging-promote.mjs");
    expect(promote).not.toContain('mode: "evidence-only"');
    expect(promote).toContain("CLOUDFRONT_DOMAIN_MISSING");
    expect(promote).toContain("/api/health");
    expect(promote).toContain("ALB_NO_HEALTHY_TARGETS");
    expect(promote).toContain("ECS_SERVICE_COUNTS");
    expect(promote).toContain("ECS_CURRENT_DEPLOYMENT_FAILURE");
    expect(promote).toContain("ecrRegistryDigest");
    expect(promote).toContain("canonicalLocalImageManifestDigest");
    expect(promote).toContain("LOADED_IMAGE_CONFIG_MISMATCH");
    expect(promote).not.toContain("ECR_DIGEST_MISMATCH");
    expect(promote).not.toContain("digestMatch: true");
    expect(promote).toContain("SHA256SUMS-${");
    expect(promote).not.toMatch(/includes\(["']<html/);
    expect(promote).not.toMatch(/failed:\s*\$\{result\.(stderr|stdout)/);
    expect(read(".github/workflows/staging-deploy.yml")).toContain("STAGING_RUNTIME_STARTED_AT");
    expect(read(".github/workflows/staging-deploy.yml")).toContain(
      "Teardown to canonical resting state",
    );
    expect(read(".github/workflows/staging-deploy.yml")).toContain("detailed-exitcode");
  });

  it("canonical promotion helpers reject mutable authority", () => {
    expect(
      buildEcrImageRef("009293460199", "sa-east-1", "cpy-api", `sha256:${"b".repeat(64)}`),
    ).toContain("@sha256:");
    expect(() =>
      buildEcrImageRef("009293460199", "sa-east-1", "cpy-other", `sha256:${"b".repeat(64)}`),
    ).toThrow(/UNEXPECTED_ECR_REPOSITORY/);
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
