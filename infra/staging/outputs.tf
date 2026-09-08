output "runtime_enabled" {
  value = var.runtime_enabled
}

output "runtime_ready" {
  value = local.runtime_ready
}

output "vpc_id" {
  value = aws_vpc.staging.id
}

output "ecr_repository_urls" {
  value = { for k, r in aws_ecr_repository.services : k => r.repository_url }
}

output "ecs_cluster_name" {
  value = aws_ecs_cluster.staging.name
}

output "web_bucket_name" {
  value = aws_s3_bucket.web.bucket
}

output "cloudfront_domain_name" {
  value = try(aws_cloudfront_distribution.staging[0].domain_name, null)
}

output "alb_dns_name" {
  value = try(aws_lb.api[0].dns_name, null)
}

output "alb_internal" {
  value = try(aws_lb.api[0].internal, null)
}
