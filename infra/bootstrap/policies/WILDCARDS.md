# Unavoidable Resource:"*" Allow statements (documented)

These remain after hardening. Automated tests forbid Action:"*" and dangerous IAM/NAT/state APIs.

## State policy

None (exact bucket/object ARNs only).

## Network policy

- **VpcDiscovery** / describe APIs: AWS EC2 describe actions require `Resource:"*"`.
- **Create*** with `aws:RequestTag` (VPC/subnet/IGW/SG/route table): create APIs are not resource-ARN-scoped until after create; constrained by RequestTag.
- **ELB describe** discovery: requires `Resource:"*"`.

## Edge policy

- **CloudFrontDiscovery** list/get/describe function: CloudFront list APIs require `Resource:"*"`.
- **CloudFrontOac** create/update/delete OAC: OAC APIs do not support reliable tag-based IAM conditions; left on `*` with invariant documentation.
- **CloudFrontFunctionExact**: Create/Update/Publish/Delete scoped to
  `arn:aws:cloudfront::009293460199:function/controlpyme-staging-api-prefix-rewrite`.
- **CloudFrontCreateTagged** / **CloudFrontMutation**: create requires `*`; mutations use ResourceTag conditions where supported (still Resource `*` + condition).
- Web object sync only; **Deny** on PAB/ownership/encryption/versioning/DeleteBucket (bootstrap-owned boundary).

## Workload policy

- **EcrAuthorization** `ecr:GetAuthorizationToken`: AWS requires `Resource:"*"`.
- **EcsDiscovery** list/describe: ECS list APIs require `Resource:"*"`.
- **EcsTaskDefinitionStar** `RegisterTaskDefinition` / `DeregisterTaskDefinition`: AWS does not support family-scoped resource ARNs for these actions.
- **EcsCreateCluster**: create is not ARN-scoped; follow-on mutations use cluster/service ARN patterns + tags.

Each case is retained only because AWS IAM does not offer a tighter resource ARN for that API.
