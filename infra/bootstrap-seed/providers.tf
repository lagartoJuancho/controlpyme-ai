locals {
  standard_tags = {
    Project     = "ControlPyme"
    Environment = "staging"
    ManagedBy   = "OpenTofu"
  }

  state_bucket_name = "controlpyme-009293460199-staging-tofu-state"
}

provider "aws" {
  region              = var.aws_region
  allowed_account_ids = ["009293460199"]

  default_tags {
    tags = local.standard_tags
  }
}
