locals {
  standard_tags = {
    Project     = "ControlPyme"
    Environment = "staging"
    ManagedBy   = "OpenTofu"
  }

  name_prefix = "controlpyme-staging"
  web_bucket  = "controlpyme-009293460199-staging-web"

  api_rewrite_function_name = "controlpyme-staging-api-prefix-rewrite"

  azs = ["${var.aws_region}a", "${var.aws_region}b"]

  public_subnet_cidrs  = ["10.40.0.0/24", "10.40.1.0/24"]
  private_subnet_cidrs = ["10.40.10.0/24", "10.40.11.0/24"]

  ecr_repositories = ["cpy-api", "cpy-worker", "cpy-scheduler"]

  task_families = {
    api       = "controlpyme-staging-cpy-api"
    worker    = "controlpyme-staging-cpy-worker"
    scheduler = "controlpyme-staging-cpy-scheduler"
  }

  runtime_images = {
    api       = "${aws_ecr_repository.services["cpy-api"].repository_url}@${var.image_digests.api}"
    worker    = "${aws_ecr_repository.services["cpy-worker"].repository_url}@${var.image_digests.worker}"
    scheduler = "${aws_ecr_repository.services["cpy-scheduler"].repository_url}@${var.image_digests.scheduler}"
  }

  # Digests alone persist task-definition configuration (Option D foundation).
  digests_ready = alltrue([
    var.image_digests.api != "",
    var.image_digests.worker != "",
    var.image_digests.scheduler != "",
  ])

  # Paid runtime path: services + ALB + CloudFront VPC Origin.
  runtime_ready = var.runtime_enabled && local.digests_ready
}

check "no_latest_images" {
  assert {
    condition = alltrue([
      for v in values(var.image_digests) : !strcontains(lower(v), "latest")
    ])
    error_message = "latest is forbidden as an image authority."
  }
}

check "runtime_requires_digests" {
  assert {
    condition     = !var.runtime_enabled || local.runtime_ready
    error_message = "runtime_enabled=true requires sha256 digests for api, worker, and scheduler."
  }
}
