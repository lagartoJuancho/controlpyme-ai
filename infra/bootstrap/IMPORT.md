# Bootstrap import contract

Existing resources created outside OpenTofu (Steps 3D / 3F):

| Resource           | Identifier                                                                    |
| ------------------ | ----------------------------------------------------------------------------- |
| OIDC provider      | `arn:aws:iam::009293460199:oidc-provider/token.actions.githubusercontent.com` |
| GitHub deploy role | `arn:aws:iam::009293460199:role/ControlPymeGitHubStagingDeployRole`           |

This stack reads them via **data sources** and asserts ARN/audience invariants.
They remain externally created prerequisites unless a future human-run import into
managed resources is authorized.

## Optional future import (human only — mutates AWS state tracking)

```bash
# NOT authorized during #20 code-only PR
tofu import 'aws_iam_openid_connect_provider.github' \
  'arn:aws:iam::009293460199:oidc-provider/token.actions.githubusercontent.com'
tofu import 'aws_iam_role.github_deploy' ControlPymeGitHubStagingDeployRole
```

Do not execute these commands until a separate authorization allows AWS mutation.
