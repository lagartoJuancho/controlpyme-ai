variable "aws_region" {
  type    = string
  default = "sa-east-1"
}

variable "aws_account_id" {
  type    = string
  default = "009293460199"
}

variable "runtime_enabled" {
  type        = bool
  description = "Option D: when true, provision ALB/CloudFront/Fargate for smoke. Default false (ephemeral)."
  default     = false
}

variable "image_digests" {
  type = object({
    api       = string
    worker    = string
    scheduler = string
  })
  description = "ECR registry digests (sha256:...) for ECS task definitions. Required when runtime_enabled=true."
  default = {
    api       = ""
    worker    = ""
    scheduler = ""
  }

  validation {
    condition = alltrue([
      for v in [var.image_digests.api, var.image_digests.worker, var.image_digests.scheduler] :
      v == "" || startswith(v, "sha256:")
    ])
    error_message = "image_digests values must be empty or start with sha256:."
  }
}

variable "ecs_execution_role_arn" {
  type        = string
  description = "Bootstrap ECS execution role ARN."
  default     = "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsExecutionRole"
}

variable "ecs_task_role_arn" {
  type        = string
  description = "Bootstrap ECS task role ARN."
  default     = "arn:aws:iam::009293460199:role/controlpyme/staging/ControlPymeStagingEcsTaskRole"
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}
