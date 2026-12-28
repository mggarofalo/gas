## Why

When a page's data fails to load, the web app shows the wrong thing. The fill-up list, the imports page and the vehicles page show their empty state ("No fill-ups found", "No vehicles"), and the fill-up detail and edit pages say "Fill-up not found.", for any failure: a 500, a dropped connection, a timeout. The dashboard and the YNAB settings page render with blanks. A request that never answers leaves the spinner up with no end, and so does opening a page while offline.

## What Changes

- A page whose data failed to load, with nothing cached to show, shows an error panel with the message and a "Try again" button, never the empty state or "not found". A real 404 on a fill-up still reads "Fill-up not found."
- A 4xx response is not retried. A network error or a 408, 429 or 5xx response is retried once, as before.
- A page opened while offline, with nothing cached, says "You're offline" and loads by itself when the connection returns.
- A JSON read that has had no answer for 20 seconds stops and shows the error panel.
- The first-load spinner appears only after 200 ms and has a screen-reader label.
- A failed background refresh of data already on screen changes nothing.

Out of scope: a timeout on saves, uploads and receipt downloads; a "couldn't refresh" notice; skeleton screens; a global progress bar; an offline cache or service worker; keeping the previous page of a list while the next loads (change `keep-previous-page`).

No endpoint's request or response shape changes, so `src/frontend/src/lib/types.ts` does not change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-async-feedback`: adds the first-load, failed-load, offline-load and read-timeout requirements.

## Impact

`src/frontend` only: a new `components/QueryState.tsx`, `lib/api.ts` (read timeout), `lib/queryClient.ts` (retry rule), every route that loads data, `docs/design/frontend.md`, and tests in `tests/frontend`.
