provider "aws" {
  region              = var.aws_region
  allowed_account_ids = ["009293460199"]

  default_tags {
    tags = local.standard_tags
  }
}
