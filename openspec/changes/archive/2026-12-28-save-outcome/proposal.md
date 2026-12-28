## Why

A failed save reports itself in a toast that disappears after four seconds, away from the form the person is looking at. A save made while the phone is offline never fails at all: TanStack Query pauses the request until the connection returns, so the button says "Saving..." forever. And a new fill-up always says "Fill-up created", even when the YNAB push that the save waited for has failed; the person finds out later, from a flag in the list.

## What Changes

- A failed form save shows its error inline in the form, as an alert that takes focus and stays until the next submit. It no longer uses a toast.
- A save made while offline fails at once with "Couldn't reach the server" instead of waiting for the connection.
- After a new fill-up is saved, a second toast reports the YNAB outcome from the response: sent, failed (with the error) or not yet confirmed.

Out of scope: retrying a failed save automatically; queueing saves made offline; a timeout on saves (aborting a write does not stop the server and invites a duplicate); changing how the API pushes to YNAB or making create idempotent; errors from row actions, which stay toasts.

No endpoint's request or response shape changes. `POST /api/fill-ups` already returns the whole fill-up, including `ynabSyncStatus` and `ynabSyncError`; the web app typed that response as `{ id }` and now types it as `FillUp`, which `src/frontend/src/lib/types.ts` already defines, so that file does not change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-async-feedback`: adds where a failed form save is shown and what a save does while offline.
- `fill-up-entry-ui`: saving a new fill-up reports the YNAB outcome and shows a failure inline.

## Impact

`src/frontend` only: a new `components/FormError.tsx`, `lib/queryClient.ts` (mutation `networkMode`), every route with a form, and tests in `tests/frontend`.
