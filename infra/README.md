# infra

OpenTofu staging delivery path for ControlPyme AI (EP-14-002 / #20).

## Layout

| Path                  | Purpose                                                                                                         | Who runs                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `bootstrap/`          | State bucket, ECS IAM roles, GitHub deploy policies, SLR prerequisites, import contracts for existing OIDC/role | **Human only** (`controlpyme-admin`)                 |
| `staging/`            | VPC, ECR, ECS, internal ALB, CloudFront VPC Origin, private web S3                                              | GitHub Actions OIDC after `CPY_STAGING_ENABLED=true` |
| `bootstrap/policies/` | Customer-managed IAM policy JSON (State / Network / Edge / Workload)                                            | Defined in bootstrap; **not attached by this PR**    |

## Authority (do not invent)

- AWS account: `009293460199`
- Region: `sa-east-1`
- GitHub OIDC role: `arn:aws:iam::009293460199:role/ControlPymeGitHubStagingDeployRole`
- Immutable develop subject: `repo:lagartoJuancho@161023331/controlpyme-ai@1274536410:ref:refs/heads/develop`
- Canonical #19 artifact: SHA `e62a0ee779e5d0edb82e2efcbce6142608f80c2f`, run `34211343482`, artifact `10050028534`

## OpenTofu

Pinned via `.opentofu-version` and workflow install: **1.10.6** (native S3 `use_lockfile`).

AWS provider locked in each stack’s `.terraform.lock.hcl`.

## State backend

Bucket: `controlpyme-009293460199-staging-tofu-state`  
Key: `stacks/staging/controlpyme.tfstate`  
Locking: `use_lockfile = true` (no DynamoDB)

## Ephemeral staging (Option D)

Variable `runtime_enabled` defaults to **`false`**.

- `false`: cheap foundation only (VPC/ECR/cluster/task defs/web bucket/log groups).
- `true`: ALB + CloudFront VPC Origin + Fargate services for smoke.
- After smoke: return to `false` (teardown workflow). Never destroy the state backend or bootstrap IAM from GitHub.

## Cloud safety

Repository variable `CPY_STAGING_ENABLED` must equal exactly `true` before plan/deploy/teardown perform AWS calls.  
**This PR does not create that variable.** Merging alone cannot authorize cloud mutation.

## Human bootstrap sequence (later authorization)

1. From a trusted workstation with `controlpyme-admin` MFA credentials: apply `bootstrap/` (local state first, then migrate to the created S3 backend).
2. Import existing OIDC provider + GitHub deploy role per `bootstrap/IMPORT.md`.
3. Review and attach the four policy documents to `ControlPymeGitHubStagingDeployRole` (separate human step).
4. Set `CPY_STAGING_ENABLED=true` only after independent review.
5. Run `staging-plan` → `staging-deploy` (promotes #19, smoke, finally `runtime_enabled=false`).
