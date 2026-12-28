## Context

Forms save through TanStack Query mutations (sign in and change password call the API directly from their submit handler). Each mutation's `onError` raises a toast. The client's default mutation `networkMode` is `online`. Everything here is in `src/frontend`.

## Goals / Non-Goals

**Goals:** a failed save is reported where the person is looking and stays there; an offline save fails instead of hanging; a new fill-up's toast tells the truth about YNAB.

**Non-Goals:** an offline queue, save timeouts, automatic retry, any backend change.

## Decisions

- **`FormError` renders the mutation's own error.** Each form passes `mutation.error` through `errorMessage` to a `FormError` component (`role="alert"`, `tabIndex={-1}`, focused when it appears). The mutation clears its error when the next call starts, so "stays until the next submit" needs no extra state. The `onError` toasts go. Sign in and change password keep their local error state and their place above the form, and use the same component.
- **Shared mutations are reset when their form closes.** The vehicle edit form, the import edit form and the token form share one mutation across openings, so closing or switching the form calls `mutation.reset()`; otherwise a stale error would show on the next opening.
- **Mutations use `networkMode: "always"`**, set once in `lib/queryClient.ts`. With the default, `@tanstack/query-core` checks `onlineManager.isOnline()` before the first attempt (`canFetch` in `retryer.js`) and leaves the mutation pending and paused while offline. With `always` the request is sent, `fetch` rejects with a `TypeError`, and `errorMessage` turns that into "Couldn't reach the server". Queries keep the default; the `query-states` change deals with them.
- **The YNAB outcome is a second toast.** The save toast keeps its text ("Fill-up created", or the receipt variant). When the response's `ynabSyncStatus` is `synced` a success toast says "Sent to YNAB"; `failed` raises an error toast with `ynabSyncError` and where to retry; `pending` raises an info toast; `none` raises nothing. The wording matches the retry on the detail page.

## Risks / Trade-offs

- `navigator.onLine` can be wrong in either direction; with `always` it no longer matters for saves, because the request itself decides.
- A save that reached the server but whose response was lost shows "Couldn't reach the server", and saving again creates a second fill-up. → Unchanged from today, and not fixable in the client; idempotent create is a backend change outside this work.
- Moving focus to the error takes it from a field the person may be editing. → The error is next to the button they pressed, and one Tab away from it.
