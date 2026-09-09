# Existing manually-created authority from Steps 3D/3F.
# Import after first human bootstrap apply (see IMPORT.md). Do NOT run import in CI.

data "aws_iam_openid_connect_provider" "github" {
  arn = local.oidc_provider_arn
}

data "aws_iam_role" "github_deploy" {
  name = local.github_role_name
}

check "github_oidc_audience" {
  assert {
    condition     = contains(data.aws_iam_openid_connect_provider.github.client_id_list, "sts.amazonaws.com")
    error_message = "GitHub OIDC provider audience must include sts.amazonaws.com."
  }
}

check "github_role_arn" {
  assert {
    condition     = data.aws_iam_role.github_deploy.arn == local.github_role_arn
    error_message = "GitHub deploy role ARN mismatch."
  }
}
