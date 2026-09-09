resource "aws_cloudfront_function" "api_prefix_rewrite" {
  name    = local.api_rewrite_function_name
  runtime = "cloudfront-js-2.0"
  comment = "Strip /api prefix for same-origin API routing (/api/health -> /health)"
  publish = true
  code    = <<-EOF
    function handler(event) {
      var request = event.request;
      var uri = request.uri;
      if (uri === '/api') {
        request.uri = '/';
      } else if (uri.indexOf('/api/') === 0) {
        request.uri = uri.substring(4);
        if (request.uri === '') {
          request.uri = '/';
        }
      }
      return request;
    }
  EOF
}

resource "aws_cloudfront_origin_access_control" "web" {
  name                              = "${local.name_prefix}-web-oac"
  description                       = "OAC for ControlPyme staging web bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_vpc_origin" "api" {
  count = local.runtime_ready ? 1 : 0

  vpc_origin_endpoint_config {
    name                   = "${local.name_prefix}-api-origin"
    arn                    = aws_lb.api[0].arn
    http_port              = 80
    https_port             = 443
    origin_protocol_policy = "http-only"

    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }

  tags = local.standard_tags
}

resource "aws_cloudfront_distribution" "staging" {
  count = local.runtime_ready ? 1 : 0

  enabled             = true
  is_ipv6_enabled     = true
  comment             = "ControlPyme staging ephemeral edge"
  default_root_object = "index.html"
  price_class         = "PriceClass_100"

  origin {
    domain_name              = data.aws_s3_bucket.web.bucket_regional_domain_name
    origin_id                = "web-s3"
    origin_access_control_id = aws_cloudfront_origin_access_control.web.id
  }

  origin {
    domain_name = aws_lb.api[0].dns_name
    origin_id   = "api-vpc"

    vpc_origin_config {
      vpc_origin_id = aws_cloudfront_vpc_origin.api[0].id
    }
  }

  default_cache_behavior {
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "web-s3"
    viewer_protocol_policy = "redirect-to-https"
    compress               = true

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }

  ordered_cache_behavior {
    path_pattern           = "/api/*"
    allowed_methods        = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods         = ["GET", "HEAD"]
    target_origin_id       = "api-vpc"
    viewer_protocol_policy = "redirect-to-https"
    compress               = true

    forwarded_values {
      query_string = true
      headers      = ["*"]
      cookies {
        forward = "all"
      }
    }

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.api_prefix_rewrite.arn
    }

    min_ttl     = 0
    default_ttl = 0
    max_ttl     = 0
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = merge(local.standard_tags, {
    Name = "${local.name_prefix}-cf"
  })
}

data "aws_iam_policy_document" "web_oac" {
  count = local.runtime_ready ? 1 : 0

  statement {
    sid    = "AllowCloudFrontOACRead"
    effect = "Allow"

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    actions   = ["s3:GetObject"]
    resources = ["${data.aws_s3_bucket.web.arn}/*"]

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.staging[0].arn]
    }
  }
}

resource "aws_s3_bucket_policy" "web" {
  count  = local.runtime_ready ? 1 : 0
  bucket = data.aws_s3_bucket.web.id
  policy = data.aws_iam_policy_document.web_oac[0].json
}
