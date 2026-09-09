# Bootstrap seed — human-run one-shot

Creates ONLY the OpenTofu remote-state S3 bucket. Local state is unavoidable
for this first authority. After apply, `infra/bootstrap` and `infra/staging`
use this bucket via committed remote backends (no source uncommenting).

Account: `009293460199` · Region: `sa-east-1`
