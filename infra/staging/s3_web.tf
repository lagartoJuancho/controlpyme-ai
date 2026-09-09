# Web bucket security foundation is owned by infra/bootstrap.
# Staging only references it for OAC policy + CloudFront origin wiring.

data "aws_s3_bucket" "web" {
  bucket = local.web_bucket
}

check "web_bucket_name" {
  assert {
    condition     = data.aws_s3_bucket.web.bucket == "controlpyme-009293460199-staging-web"
    error_message = "Staging must use the exact bootstrap-owned web bucket name."
  }
}
