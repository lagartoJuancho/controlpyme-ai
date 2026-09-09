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
