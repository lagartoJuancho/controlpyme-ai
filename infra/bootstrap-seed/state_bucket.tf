resource "aws_s3_bucket" "tofu_state" {
  bucket = local.state_bucket_name

  tags = merge(local.standard_tags, {
    Name = local.state_bucket_name
    Role = "opentofu-state"
  })

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "tofu_state" {
  bucket = aws_s3_bucket.tofu_state.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tofu_state" {
  bucket = aws_s3_bucket.tofu_state.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "tofu_state" {
  bucket = aws_s3_bucket.tofu_state.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "tofu_state" {
  bucket = aws_s3_bucket.tofu_state.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "tofu_state" {
  bucket = aws_s3_bucket.tofu_state.id

  depends_on = [aws_s3_bucket_versioning.tofu_state]

  rule {
    id     = "retain-noncurrent-state-objects"
    status = "Enabled"

    filter {
      prefix = "stacks/"
    }

    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }
}

output "state_bucket_name" {
  value = aws_s3_bucket.tofu_state.bucket
}

output "state_bucket_arn" {
  value = aws_s3_bucket.tofu_state.arn
}
