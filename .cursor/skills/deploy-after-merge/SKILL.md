---
name: deploy-after-merge
description: Executes the required post-merge deploy workflow for ControlPyme AI by detecting affected runtimes, deploying only what changed, and updating Trello. Use only after approved merge.
---

# Deploy After Merge

## Instructions

Deploy only after an approved merge.

1. Confirm the branch was merged with Juan approval.
2. Determine affected runtime:
   - `web`
   - `api`
   - `worker`
   - `shared`
   - `docs only`
3. If docs only, do not deploy.
4. If web changed, deploy web.
5. If api changed, deploy api.
6. If worker changed, deploy worker.
7. If shared changed, deploy affected consumers.
8. Run post-deploy validation.
9. Update Trello.

## Trello Deploy Update

Record:

- Commit or merge reference.
- Deploy performed.
- URL if available.
- Post-deploy validation.
- Final state or blocker.

## Failure Handling

If deploy fails:

- Document the exact error without secrets.
- Move the card to `Blocked` or `Testing` as appropriate.
- Add next action in Trello.
- Do not mark `Done`.

## Stop Conditions

Stop and ask Juan if deploy target, credentials, environment, release approval, or production impact is unclear.
