## Context

Each page reads its data with TanStack Query and branches on `isLoading`, then treats "no data" as empty or not found. `isLoading` is false once a query has failed, so failures fall into the empty branch. Queries retry once whatever the error. `apiFetch` has no timeout. Everything here is in `src/frontend`.

## Goals / Non-Goals

**Goals:** every page tells loading, failed, offline and empty apart; a stalled read ends; permanent errors aren't retried.

**Non-Goals:** timeouts on writes, a refresh-failed notice, skeletons, offline caching.

## Decisions

- **`QueryState` renders whatever a query with no data should show.** Pages keep their early return but hand the query over: `if (data === undefined) return <QueryState query={query} />`. It shows the error panel for a failed query, the offline panel for a paused one, and otherwise a spinner that waits 200 ms. A page with two required queries passes the first one that has no data. Because pages test `data === undefined` rather than `isLoading`, a failed refetch of cached data keeps the data on screen, which is the wanted behaviour for "refetch fails with cached data".
- **The error panel shows `errorMessage(error)`** and a "Try again" button that calls `refetch()`. A page may pass `notFoundMessage`; a 404 then shows that text without the button, since retrying cannot help.
- **The retry rule lives in `lib/queryClient.ts`:** retry once when `isTransient(error)` (network error, 408, 429, 5xx), except a read timeout, which is not retried so the panel appears at 20 seconds rather than 41.
- **The timeout is in `apiFetch`, for GET only.** It aborts the request with an `AbortController` after 20 seconds and throws `RequestTimeoutError` ("The server took too long to respond"). `apiFetchRaw` has none, so receipt downloads and uploads are unaffected, and no write is ever aborted: aborting a write does not stop the server, and the person would save again.
- **Offline uses TanStack Query's own state.** Queries keep the default `networkMode: "online"`, so a query started offline has `fetchStatus: "paused"` and resumes by itself. The panel needs no button.
- **Forms that cannot work without a lookup show its failure.** The new and edit fill-up forms need the vehicle list; when it fails or is paused with nothing cached, they show the same panel in place of the form. While it is only loading, the new form still renders at once, as today.

## Risks / Trade-offs

- 20 seconds may cut off a slow but working read on the Raspberry Pi. → Reads are small JSON queries that normally take well under a second, and "Try again" is one press.
- `navigator.onLine` can report offline on a LAN-only network where the server is reachable. → The page then waits, as it does today; this change only replaces the endless spinner with an explanation.
- A 200 ms delay means a blank area before the spinner. → It avoids a flash on fast loads, which are the usual case.
