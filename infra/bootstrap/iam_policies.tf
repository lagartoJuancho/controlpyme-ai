locals {
  github_policy_files = {
    State    = "${path.module}/policies/ControlPymeGitHubStagingStatePolicy.json"
    Network  = "${path.module}/policies/ControlPymeGitHubStagingNetworkPolicy.json"
    Edge     = "${path.module}/policies/ControlPymeGitHubStagingEdgePolicy.json"
    Workload = "${path.module}/policies/ControlPymeGitHubStagingWorkloadPolicy.json"
  }
}

resource "aws_iam_policy" "github_deploy" {
  for_each = local.github_policy_files

  name        = "ControlPymeGitHubStaging${each.key}Policy"
  description = "GitHub Actions OIDC deploy authority (${each.key}) for ControlPyme staging. Attach only after human authorization."
  path        = local.iam_path
  policy      = file(each.value)

  tags = merge(local.standard_tags, {
    Name = "ControlPymeGitHubStaging${each.key}Policy"
  })
}

resource "aws_iam_role_policy_attachment" "github_deploy" {
  for_each = var.attach_github_deploy_policies ? aws_iam_policy.github_deploy : {}

  role       = local.github_role_name
  policy_arn = each.value.arn
}
