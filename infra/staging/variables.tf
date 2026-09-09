variable "aws_region" {
  type    = string
  default = "sa-east-1"

  validation {
    condition     = var.aws_region == "sa-east-1"
    error_message = "ControlPyme #20 staging region must be sa-east-1."
  }
}

variable "aws_account_id" {
  type    = string
  default = "009293460199"

  validation {
    condition     = var.aws_account_id == "009293460199"
    error_message = "ControlPyme #20 staging account must be 009293460199."
  }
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
  description = "ECR registry digests (sha256: + 64 lowercase hex) for ECS task definitions. Required when runtime_enabled=true."
  default = {
    api       = ""
    worker    = ""
    scheduler = ""
  }

  validation {
    condition = alltrue([
      for v in [var.image_digests.api, var.image_digests.worker, var.image_digests.scheduler] :
      v == "" || can(regex("^sha256:[0-9a-f]{64}$", v))
    ])
    error_message = "image_digests values must be empty or match ^sha256:[0-9a-f]{64}$."
  }

  validation {
    condition = (
      length([for v in [var.image_digests.api, var.image_digests.worker, var.image_digests.scheduler] : v if v != ""]) == 0
      || length([for v in [var.image_digests.api, var.image_digests.worker, var.image_digests.scheduler] : v if v != ""]) == 3
    )
    error_message = "image_digests must be all empty or all three populated (no partial set)."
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
