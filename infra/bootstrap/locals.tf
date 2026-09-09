locals {
  standard_tags = {
    Project     = "ControlPyme"
    Environment = "staging"
    ManagedBy   = "OpenTofu"
  }

  state_bucket_name = "controlpyme-009293460199-staging-tofu-state"
  web_bucket_name   = "controlpyme-009293460199-staging-web"
  github_role_name  = "ControlPymeGitHubStagingDeployRole"
  github_role_arn   = "arn:aws:iam::${var.aws_account_id}:role/${local.github_role_name}"
  oidc_provider_arn = "arn:aws:iam::${var.aws_account_id}:oidc-provider/token.actions.githubusercontent.com"

  ecs_execution_role_name = "ControlPymeStagingEcsExecutionRole"
  ecs_task_role_name      = "ControlPymeStagingEcsTaskRole"
  iam_path                = "/controlpyme/staging/"
}
