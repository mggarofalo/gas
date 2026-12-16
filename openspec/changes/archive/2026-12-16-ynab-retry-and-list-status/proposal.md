## Why

When a YNAB send fails (for example after the YNAB token was revoked), the fill-up is left `failed` and the web app offers no way to send it again: `POST /api/fill-ups/{id}/ynab-sync` exists but nothing calls it, and the error is not shown. The fill-up list also gives no hint that a fill-up never reached YNAB, so failures go unnoticed.

## What Changes

- The fill-up response gains `ynabSyncError`, so the web app can show why a send failed.
- The fill-up detail page shows the YNAB error and offers a retry for `failed` and `pending` fill-ups. The retry calls the existing sync endpoint, refreshes the fill-up and reports the outcome.
- The fill-up list shows a small YNAB status flag on each `failed` or `pending` fill-up, in both the table and the cards. `synced` and `none` show nothing.
- The status badge colours `failed` as an error (it previously only coloured a status named `error`, which no service sets).

Out of scope: any change to how a send decides to look up or post (`ynab-push-sync` is unchanged, including that a `pending` retry only looks up); a retry action on the list; Paperless resync; bulk retry.

Endpoints whose response shape changes: `GET /api/fill-ups`, `GET /api/fill-ups/{id}`, `POST /api/fill-ups` and `PUT /api/fill-ups/{id}` (every fill-up response) gain `ynabSyncError` (string or null). The change is additive, not breaking. `src/frontend/src/lib/types.ts` changes with it. The sync endpoint's response is unchanged.

No EF migration or data backfill: `YnabSyncError` is already stored.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `fill-up-records`: the fill-up response includes `ynabSyncError`.
- `web-pages`: the fill-up detail page shows the YNAB error and offers a retry; the fill-up list flags fill-ups whose YNAB send failed or is pending. A retry from the list is left out: the detail page is where the owner reads the error before retrying.

## Impact

`GasTracker.Core` (`FillUpDto`), `GasTracker.Api` (`Mappings.cs`), `src/frontend` (`types.ts`, a shared `SyncBadge` component, `FillUpDetail.tsx`, `FillUps.tsx`), and tests in `tests/GasTracker.Tests` and `tests/frontend`.
