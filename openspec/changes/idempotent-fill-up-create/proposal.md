## Why

`POST /api/fill-ups` saves the fill-up, then waits for the YNAB send, which can take many seconds, before it answers. When the phone loses that answer, the form still shows the data and the person presses Save again. The second request creates a second fill-up, and because the YNAB memo marker is derived from the fill-up id, it also sends a second transaction to YNAB.

## What Changes

- `POST /api/fill-ups` accepts an optional `id` form field, a GUID chosen by the client, which becomes the fill-up's id. A repeat of a request whose `id` already names a fill-up in the caller's household returns 200 with that fill-up and does nothing else: no second row, no receipt handling and no YNAB send. The first request still returns 201.
- A repeat is recognised by the failed insert (the primary key), not by a lookup beforehand, so it is also safe while the first request is still waiting on YNAB.
- An `id` that is taken by a fill-up the caller cannot see (another household's), or by one of the caller's fill-ups whose vehicle, date, odometer, gallons, price or total differ from the request, returns 409 with one message for both.
- An `id` that is not a GUID, or is the all-zero GUID, returns 400.
- A request without `id` behaves as before, so the previous web client keeps working.
- A receipt sent with the create request is now checked before the fill-up is saved. Before, an invalid receipt returned 400 but left the fill-up saved and never sent to YNAB; with a repeatable request that would let a second Save report success for it.
- The new fill-up form chooses an id when it opens and sends it with every Save.

Out of scope: any change to `YnabPushSyncService` or to when the send happens; sending to YNAB on a repeat (a fill-up whose first request died between the save and the send stays `none` and is sent with the existing `POST /api/fill-ups/{id}/ynab-sync`); idempotency for updates, deletes, vehicles or receipt uploads; expiry of ids; pending and error handling on the form beyond sending the id.

Endpoints whose request or response shape changes: `POST /api/fill-ups` gains the optional `id` field, the 200 response for a repeat, and the 409 and 400 responses above. The change is additive, not breaking. `src/frontend/src/lib/types.ts` does not change.

No EF migration and no data backfill: the id is the existing primary key of `fill_ups`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `fill-up-records`: creating a fill-up accepts a client-chosen id and is idempotent on it.
- `fill-up-receipts`: a receipt on create is checked before the fill-up is saved.
- `household-tenancy`: an id taken in another household is refused without showing that fill-up.
- `fill-up-entry-ui`: the new form sends one id per form with every Save.

## Impact

`GasTracker.Core` (`IFillUpRepository`), `GasTracker.Infrastructure` (`FillUpRepository`), `GasTracker.Api` (`FillUpEndpoints`), `src/frontend` (`lib/uuid.ts`, `routes/NewFillUp.tsx`), `docs/design`, and tests in `tests/GasTracker.Tests` and `tests/frontend`.
