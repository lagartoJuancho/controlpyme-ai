resource "aws_cloudwatch_log_group" "services" {
  for_each = toset(["cpy-api", "cpy-worker", "cpy-scheduler"])

  name              = "/ecs/${local.name_prefix}/${each.key}"
  retention_in_days = 14

  tags = merge(local.standard_tags, {
    Name = "/ecs/${local.name_prefix}/${each.key}"
  })
}
