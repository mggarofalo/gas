# Proposal

No Plane issue: this is a docs-only change that seeds the first specs.

## Why

OpenSpec was set up in #149 but `openspec/specs/` is empty, so a future change has nothing to write a delta against. This change records what the API and its background services do today, so later `feat` and `fix` changes can state exactly which behaviour they alter.

## What Changes

- Adds baseline specs for 14 capabilities. Every requirement is ADDED.
- The specs describe current behaviour, read from the code and tests at commit 2c6e3ed. Where the code looks wrong, the spec still states what it does, and design.md lists the suspected bug.
- Fills in `openspec/config.yaml` with project context and rules, and adds `AGENTS.md` (the repo had none) with the OpenSpec workflow and the commit convention, plus a `CLAUDE.md` that points to it.
- Out of scope:
  - Any code, schema or behaviour change, including fixes for the suspected bugs.
  - The web app (`src/frontend`). Its flows get their own baseline change in a separate PR.
  - The one-time MinIO to S3Mock receipt migration scripts and runbook (`scripts/*-receipts.sh`, `docs/runbooks/`). They are an operator procedure that has already run, not product behaviour.

No endpoint changes, no change to `src/frontend/src/lib/types.ts`, no EF migration and no data backfill.

## Capabilities

### New Capabilities

- `authentication`: sign-in, JWT and refresh tokens, sign-out, password change and the password policy.
- `household-tenancy`: household membership, per-request data isolation, the first-launch bootstrap and the upgrade backfill.
- `vehicles`: vehicle CRUD, deactivation and reactivation.
- `fill-up-records`: fill-up create, list, read, update and delete, and the derived trip miles, MPG and cost per mile.
- `fill-up-receipts`: receipt file rules, storage keys, attach and replace, and download.
- `fuel-statistics`: the `/api/stats` aggregates.
- `station-lookup`: nearby stations and station name search.
- `ynab-connection`: the YNAB token and sync settings, live lookups and cached accounts and categories.
- `ynab-push-sync`: sending a fill-up to YNAB without ever duplicating a transaction.
- `ynab-memo-parsing`: reading fill-up data out of a YNAB memo.
- `ynab-import-review`: pulling transactions into the review queue, editing, approving, dismissing, resetting, and vehicle memo mappings.
- `ynab-backfill`: the one-shot historical import.
- `paperless-archival`: the background upload of receipts to Paperless-ngx and the resync endpoint.
- `service-runtime`: the image, Compose secrets, startup, `/health`, web app hosting, CORS and backups.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- Files added: 14 spec files, `AGENTS.md` and `CLAUDE.md`. File changed: `openspec/config.yaml`.
- No runtime effect.
