# Bootstrap external prerequisites (Option 1 — data sources)

Existing resources created outside OpenTofu (Steps 3D / 3F) are **explicit
external prerequisites**. This stack reads them via data sources and asserts
ARN/audience invariants. They are **not** managed resources in this stack.

| Resource           | Identifier                                                                    |
| ------------------ | ----------------------------------------------------------------------------- |
| OIDC provider      | `arn:aws:iam::009293460199:oidc-provider/token.actions.githubusercontent.com` |
| GitHub deploy role | `arn:aws:iam::009293460199:role/ControlPymeGitHubStagingDeployRole`           |

## Do not import these addresses

There are **no** managed `resource "aws_iam_openid_connect_provider"` or
`resource "aws_iam_role" "github_deploy"` blocks.

Any attempt to `tofu import` those addresses is **invalid** against this
configuration (data sources cannot be imported as managed resources).

## Human bootstrap sequence

1. `infra/bootstrap-seed` — create state bucket (local state, one-shot).
2. `infra/bootstrap` — remote S3 backend already declared; apply IAM + web security foundation.
3. Attach GitHub policies only after separate human authorization (`attach_github_deploy_policies`).
4. Set `CPY_STAGING_ENABLED=true` only after independent review.
5. Run staging plan/deploy workflows.
