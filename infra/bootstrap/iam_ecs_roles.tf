data "aws_iam_policy_document" "ecs_tasks_assume" {
  statement {
    sid     = "EcsTasksAssume"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ecs_execution" {
  name               = local.ecs_execution_role_name
  path               = local.iam_path
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
  description        = "ECS task execution role for ControlPyme staging (ECR pull + logs)."

  tags = merge(local.standard_tags, {
    Name = local.ecs_execution_role_name
  })
}

data "aws_iam_policy_document" "ecs_execution" {
  statement {
    sid    = "EcrAuth"
    effect = "Allow"
    actions = [
      "ecr:GetAuthorizationToken",
    ]
    resources = ["*"]
  }

  statement {
    sid    = "EcrPull"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:GetDownloadUrlForLayer",
      "ecr:BatchGetImage",
    ]
    resources = [
      "arn:aws:ecr:${var.aws_region}:${var.aws_account_id}:repository/controlpyme-staging/cpy-api",
      "arn:aws:ecr:${var.aws_region}:${var.aws_account_id}:repository/controlpyme-staging/cpy-worker",
      "arn:aws:ecr:${var.aws_region}:${var.aws_account_id}:repository/controlpyme-staging/cpy-scheduler",
    ]
  }

  statement {
    sid    = "LogsWrite"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = [
      "arn:aws:logs:${var.aws_region}:${var.aws_account_id}:log-group:/ecs/controlpyme-staging/*",
      "arn:aws:logs:${var.aws_region}:${var.aws_account_id}:log-group:/ecs/controlpyme-staging/*:log-stream:*",
    ]
  }
}

resource "aws_iam_role_policy" "ecs_execution" {
  name   = "ControlPymeStagingEcsExecutionInline"
  role   = aws_iam_role.ecs_execution.id
  policy = data.aws_iam_policy_document.ecs_execution.json
}

resource "aws_iam_role" "ecs_task" {
  name               = local.ecs_task_role_name
  path               = local.iam_path
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
  description        = "ECS task role for ControlPyme staging (#20: zero application AWS permissions)."

  tags = merge(local.standard_tags, {
    Name = local.ecs_task_role_name
  })
}
