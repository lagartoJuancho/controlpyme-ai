output "state_bucket_name" {
  value       = local.state_bucket_name
  description = "Created by infra/bootstrap-seed; referenced here for contract clarity."
}

output "web_bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "web_bucket_arn" {
  value = aws_s3_bucket.web.arn
}

output "ecs_execution_role_arn" {
  value = aws_iam_role.ecs_execution.arn
}

output "ecs_task_role_arn" {
  value = aws_iam_role.ecs_task.arn
}

output "github_deploy_policy_arns" {
  value = { for k, p in aws_iam_policy.github_deploy : k => p.arn }
}

output "github_oidc_provider_arn" {
  value = data.aws_iam_openid_connect_provider.github.arn
}

output "github_deploy_role_arn" {
  value = data.aws_iam_role.github_deploy.arn
}

output "attach_github_deploy_policies" {
  value = var.attach_github_deploy_policies
}
