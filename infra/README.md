# infra

OpenTofu staging delivery path for ControlPyme AI (EP-14-002 / #20).

## Layout

| Path                  | Purpose                                                                                                | Who runs                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `bootstrap-seed/`     | One-shot S3 remote-state bucket (local state)                                                          | **Human only**                                       |
| `bootstrap/`          | IAM roles/policies, persistent web bucket security, SLR optional; **remote S3 backend from first run** | **Human only**                                       |
| `staging/`            | VPC, ECR, ECS, internal ALB, CloudFront VPC Origin + `/api` rewrite                                    | GitHub Actions OIDC after `CPY_STAGING_ENABLED=true` |
| `bootstrap/policies/` | State / Network / Edge / Workload IAM JSON                                                             | Defined in bootstrap; **not attached by default**    |

## Human bootstrap sequence

1. Apply `bootstrap-seed/` (creates `controlpyme-009293460199-staging-tofu-state`).
2. Apply `bootstrap/` (backend already points at that bucket — no source uncommenting).
3. Review and attach the four GitHub policies (separate authorization).
4. Set `CPY_STAGING_ENABLED=true` only after independent review.
5. Run `staging-plan` → `staging-deploy`.

## Authority (do not invent)

- AWS account: `009293460199` (provider `allowed_account_ids`)
- Region: `sa-east-1`
- GitHub OIDC role: `arn:aws:iam::009293460199:role/ControlPymeGitHubStagingDeployRole`
- Canonical #19 artifact: SHA `e62a0ee779e5d0edb82e2efcbce6142608f80c2f`, run `34211343482`, artifact `10050028534`
- OIDC provider + GitHub role: **external prerequisites** (data sources only; see `bootstrap/IMPORT.md`)

## First deploy order (staging-deploy)

1. OIDC + account/region assert
2. Foundation apply (`runtime_enabled=false`, empty digests) → ECR/VPC/cluster exist; web bucket already from bootstrap
3. Verify + promote #19 (no rebuild) into existing ECR/Web
4. Runtime apply (`runtime_enabled=true` + exact digests)
5. Fail-closed smoke: Web `/`, API `/api/health`, ALB health, ECS services
6. Teardown `runtime_enabled=false`
7. Upload durable evidence artifact (`if: always()`)

## Ephemeral staging (Option D)

`runtime_enabled` defaults **false**. Material runtime (ALB, CloudFront distribution/VPC Origin, Fargate services) is removed after smoke. Foundation + bootstrap web/state/IAM persist.

## Cloud safety

Repository variable `CPY_STAGING_ENABLED` must equal exactly `true` before plan/deploy/teardown perform AWS calls. **Not created by repository code.**
