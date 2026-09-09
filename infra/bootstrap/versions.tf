terraform {
  required_version = "= 1.10.6"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 5.100.0"
    }
  }

  # Remote state is committed from first bootstrap execution.
  # Prerequisite: human-run infra/bootstrap-seed must create this bucket first.
  backend "s3" {
    bucket       = "controlpyme-009293460199-staging-tofu-state"
    key          = "stacks/bootstrap/controlpyme.tfstate"
    region       = "sa-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
