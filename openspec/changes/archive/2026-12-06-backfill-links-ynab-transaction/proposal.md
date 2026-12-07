## Why

`POST /api/admin/ynab-backfill` builds fill-ups from transactions already in the owner's YNAB budget, but saves them with YNAB status `none` and no transaction id. A later `POST /api/fill-ups/{id}/ynab-sync` on one of them finds no GAS reference on the bank transaction and creates a second YNAB transaction for the same purchase. The project rule is that a YNAB write must never risk a duplicate.

## What Changes

- A backfilled fill-up stores its source transaction's id as its YNAB transaction id and has status `synced`, as an approved import does. Push sync already never sends a fill-up that has a transaction id.
- The backfill also skips (counting in `skipped`) a transaction that a fill-up in the household is already linked to. Without this, saving a second fill-up with the same transaction id would hit the unique index on `fill_ups.ynab_transaction_id` and fail the whole run.
- A pending import of the same transaction (left by an earlier pull) is marked `approved` in the same save; approving it later would otherwise hit the same unique index.

Out of scope: fill-ups that earlier backfills already saved without a link (they can't be matched to their transaction reliably, and no UI sends them today); duplicates within one run and odometers imported as 0 (tracked separately); the admin check on the endpoint (tracked separately).

No endpoint's request or response shape changes; `src/frontend/src/lib/types.ts` doesn't change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ynab-backfill`: backfilled fill-ups are linked to their YNAB transaction (new requirement), and de-duplication also checks the transaction id.

## Impact

`src/GasTracker/GasTracker.Api/Endpoints/YnabBackfillEndpoints.cs` and a new integration test class.
