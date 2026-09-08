# Bootstrap starts with local state, then migrates to the S3 backend it creates.
# After first human apply + backend migrate, uncomment and reconfigure:
#
# terraform {
#   backend "s3" {
#     bucket       = "controlpyme-009293460199-staging-tofu-state"
#     key          = "stacks/bootstrap/controlpyme.tfstate"
#     region       = "sa-east-1"
#     encrypt      = true
#     use_lockfile = true
#   }
# }
