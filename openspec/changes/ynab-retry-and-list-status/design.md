## Context

`YnabPushSyncService.PushAsync` already makes retries safe: it looks up the fill-up's memo reference before posting, and a `pending` fill-up is only looked up, never posted again. `POST /api/fill-ups/{id}/ynab-sync` runs it and returns `{ ynabSyncStatus, ynabTransactionId, ynabSyncError }`. The web app never calls it, and the fill-up response hides `ynabSyncError`.

## Goals / Non-Goals

**Goals:** let the owner retry a failed send from the detail page, show why it failed, and make failed or pending sends visible in the list.

**Non-Goals:** changing the send logic; retrying from the list; bulk retry.

## Decisions

- **Expose the error on the fill-up response** (`GasTracker.Core` `FillUpDto`, `GasTracker.Api` `Mappings.cs`). The detail page needs the error before any retry, and the list uses it as the flag's tooltip. The error is the owner's own data and holds YNAB's or the app's message, never the token. Alternative considered: a separate endpoint for sync details; rejected as more surface for one string. The transaction id stays hidden; nothing in the web app needs it.
- **Retry button only for `failed` and `pending`** (`src/frontend` `FillUpDetail.tsx`). `synced` and `none` have nothing to retry. The label differs because the server does different things: `failed` → "Retry YNAB Sync" (may post), `pending` → "Check YNAB Again" (only looks up). The button is disabled while the request runs, so a double click sends one request; the server's concurrency token covers the rest.
- **After a retry** the page invalidates the `["fill-up", id]` query and the `["fill-ups"]` list, and toasts the outcome: `synced` → success "Sent to YNAB"; otherwise an error toast with the returned `ynabSyncError` (or "YNAB sync is {status}"). A `none` result means sync is off or unconfigured, toasted as "YNAB sync is not configured".
- **Shared `SyncBadge`** (`src/frontend/src/components/SyncBadge.tsx`) replaces the one inside `FillUpDetail.tsx`. It colours `synced` green, `pending` yellow, `failed` red, anything else grey, and takes an optional `title`.
- **List flag** (`src/frontend` `FillUps.tsx`): a compact badge reading "YNAB failed" or "YNAB pending", with the error as its `title`, in a narrow "YNAB" column of the table and under the station on each card. Nothing is shown for other statuses, keeping the list quiet when all is well.

## Risks / Trade-offs

- A retry while the token is still revoked fails again with the same error → the toast shows that error, which tells the owner to fix the token first.
- A `pending` fill-up with no match keeps `pending` after a check → the error text already tells the owner to reconcile in YNAB; the page shows it.
