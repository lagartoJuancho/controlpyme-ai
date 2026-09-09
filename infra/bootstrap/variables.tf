variable "aws_region" {
  type        = string
  description = "Primary staging region."
  default     = "sa-east-1"

  validation {
    condition     = var.aws_region == "sa-east-1"
    error_message = "ControlPyme #20 staging region must be sa-east-1."
  }
}

variable "aws_account_id" {
  type        = string
  description = "Staging AWS account id."
  default     = "009293460199"

  validation {
    condition     = var.aws_account_id == "009293460199"
    error_message = "ControlPyme #20 staging account must be 009293460199."
  }
}

variable "manage_service_linked_roles" {
  type        = bool
  description = "Create ECS/ELB/CloudFront VPC Origin SLRs when absent. Disable if already present to avoid duplicates."
  default     = false
}

variable "attach_github_deploy_policies" {
  type        = bool
  description = "Attach GitHub deploy policies to ControlPymeGitHubStagingDeployRole. MUST remain false until human authorization."
  default     = false
}
