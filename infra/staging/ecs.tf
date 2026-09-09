resource "aws_ecs_cluster" "staging" {
  name = local.name_prefix

  setting {
    name  = "containerInsights"
    value = "disabled"
  }

  tags = merge(local.standard_tags, {
    Name = local.name_prefix
  })
}

resource "aws_ecs_cluster_capacity_providers" "staging" {
  cluster_name = aws_ecs_cluster.staging.name

  capacity_providers = ["FARGATE"]

  default_capacity_provider_strategy {
    capacity_provider = "FARGATE"
    weight            = 1
  }
}

locals {
  task_defs_enabled = local.digests_ready
}

resource "aws_ecs_task_definition" "api" {
  count = local.task_defs_enabled ? 1 : 0

  family                   = local.task_families.api
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = var.ecs_execution_role_arn
  task_role_arn            = var.ecs_task_role_arn

  container_definitions = jsonencode([
    {
      name      = "cpy-api"
      image     = local.runtime_images.api
      essential = true
      portMappings = [
        {
          containerPort = 3000
          hostPort      = 3000
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "APP_ENV", value = "staging" },
        { name = "SERVICE_NAME", value = "cpy-api" },
        { name = "HTTP_HOST", value = "0.0.0.0" },
        { name = "HTTP_PORT", value = "3000" },
        { name = "TELEMETRY_MODE", value = "disabled" },
        { name = "ERROR_TRACKING_MODE", value = "disabled" }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["cpy-api"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])

  tags = merge(local.standard_tags, {
    Name = local.task_families.api
  })
}

resource "aws_ecs_task_definition" "worker" {
  count = local.task_defs_enabled ? 1 : 0

  family                   = local.task_families.worker
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = var.ecs_execution_role_arn
  task_role_arn            = var.ecs_task_role_arn

  # Canonical #19 worker image exits after Nest ApplicationContext bootstrap
  # (no HTTP/timer keep-alive). Keep the Fargate task alive until SIGTERM without
  # rebuilding the promote-only artifact; entrypoint remains distroless node.
  # Signal handlers are required: Node as PID 1 ignores default SIGTERM.
  container_definitions = jsonencode([
    {
      name      = "cpy-worker"
      image     = local.runtime_images.worker
      essential = true
      command = [
        "--input-type=module",
        "-e",
        "process.on('SIGTERM', () => process.exit(0)); process.on('SIGINT', () => process.exit(0)); setInterval(() => {}, 1 << 30); await import('/app/dist/main.js');"
      ]
      environment = [
        { name = "APP_ENV", value = "staging" },
        { name = "SERVICE_NAME", value = "cpy-worker" },
        { name = "TELEMETRY_MODE", value = "disabled" },
        { name = "ERROR_TRACKING_MODE", value = "disabled" }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["cpy-worker"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])

  tags = merge(local.standard_tags, {
    Name = local.task_families.worker
  })
}

resource "aws_ecs_task_definition" "scheduler" {
  count = local.task_defs_enabled ? 1 : 0

  family                   = local.task_families.scheduler
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = var.ecs_execution_role_arn
  task_role_arn            = var.ecs_task_role_arn

  # Same promote-only keep-alive as cpy-worker (see worker task definition).
  container_definitions = jsonencode([
    {
      name      = "cpy-scheduler"
      image     = local.runtime_images.scheduler
      essential = true
      command = [
        "--input-type=module",
        "-e",
        "process.on('SIGTERM', () => process.exit(0)); process.on('SIGINT', () => process.exit(0)); setInterval(() => {}, 1 << 30); await import('/app/dist/main.js');"
      ]
      environment = [
        { name = "APP_ENV", value = "staging" },
        { name = "SERVICE_NAME", value = "cpy-scheduler" },
        { name = "TELEMETRY_MODE", value = "disabled" },
        { name = "ERROR_TRACKING_MODE", value = "disabled" }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["cpy-scheduler"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])

  tags = merge(local.standard_tags, {
    Name = local.task_families.scheduler
  })
}

resource "aws_ecs_service" "api" {
  count = local.runtime_ready ? 1 : 0

  name            = "cpy-api"
  cluster         = aws_ecs_cluster.staging.id
  task_definition = aws_ecs_task_definition.api[0].arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs_api.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api[0].arn
    container_name   = "cpy-api"
    container_port   = 3000
  }

  depends_on = [aws_lb_listener.api]

  tags = merge(local.standard_tags, {
    Name = "cpy-api"
  })
}

resource "aws_ecs_service" "worker" {
  count = local.runtime_ready ? 1 : 0

  name            = "cpy-worker"
  cluster         = aws_ecs_cluster.staging.id
  task_definition = aws_ecs_task_definition.worker[0].arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs_worker.id]
    assign_public_ip = true
  }

  tags = merge(local.standard_tags, {
    Name = "cpy-worker"
  })
}

resource "aws_ecs_service" "scheduler" {
  count = local.runtime_ready ? 1 : 0

  name            = "cpy-scheduler"
  cluster         = aws_ecs_cluster.staging.id
  task_definition = aws_ecs_task_definition.scheduler[0].arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs_worker.id]
    assign_public_ip = true
  }

  tags = merge(local.standard_tags, {
    Name = "cpy-scheduler"
  })
}
