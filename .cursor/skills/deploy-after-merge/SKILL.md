---
name: deploy-after-merge
description: Executes post-merge deployment decisions for backend, frontend, worker, and shared package changes. Use after merging branches or when planning release steps.
---

# Deploy After Merge

## Instructions

After a branch is merged, deploy every affected runtime:

- Backend changes require backend deploy.
- Frontend changes require frontend deploy.
- Worker changes require worker deploy.
- Shared package changes require deploying all affected consumers.
- Docs-only and Cursor-only changes usually do not require app deploy unless Juan says otherwise.

## Deploy Checklist

1. Confirm the merged changes.
2. Identify affected runtimes.
3. Run the corresponding deploy command or pipeline.
4. Verify the environment.
5. Capture URLs, versions, logs, or check links.
6. Update Trello with summary, URLs, validation, and final state.

## Stop Conditions

Stop and ask Juan if deploy target, credentials, environment, or release approval is unclear.
