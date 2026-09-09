# Service-linked roles are account-global. Default false to avoid EntityAlreadyExists.
# Enable once per account under human bootstrap when absent.

resource "aws_iam_service_linked_role" "ecs" {
  count            = var.manage_service_linked_roles ? 1 : 0
  aws_service_name = "ecs.amazonaws.com"
  description      = "Service-linked role for Amazon ECS (ControlPyme staging bootstrap)."
}

resource "aws_iam_service_linked_role" "elasticloadbalancing" {
  count            = var.manage_service_linked_roles ? 1 : 0
  aws_service_name = "elasticloadbalancing.amazonaws.com"
  description      = "Service-linked role for Elastic Load Balancing (ControlPyme staging bootstrap)."
}

resource "aws_iam_service_linked_role" "cloudfront_vpc_origin" {
  count            = var.manage_service_linked_roles ? 1 : 0
  aws_service_name = "vpcorigin.cloudfront.amazonaws.com"
  description      = "Service-linked role for CloudFront VPC Origins (ControlPyme staging bootstrap)."
}
