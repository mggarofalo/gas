## Why

Toasts carry the result of most actions, and three things about them are wrong. Each toast is its own `role="status"` or `role="alert"` element, added to the page already filled in; screen readers announce changes to a live region that already exists and often stay silent for one that arrives with its text. Error toasts disappear after four to ten seconds, so an error raised while the person looks away is lost. And on a phone the toasts sit in the bottom-right corner, on top of the Save button.

## What Changes

- Toasts are rendered inside two regions that are always on the page, one `role="status"` and one `role="alert"`, so each new toast is announced.
- Error toasts stay until dismissed. Success and information toasts still leave by themselves after 4 seconds.
- On a phone the toasts appear at the top, under the header, clear of the form buttons; from the `sm` breakpoint up they stay bottom-right. Both positions respect the safe-area inset.
- The receipt-upload failure toast, an error, therefore stays until dismissed instead of 10 seconds.

Out of scope: a notification history; grouping or limiting the number of toasts; undo actions in toasts; changing `viewport-fit`.

No endpoint's request or response shape changes, so `src/frontend/src/lib/types.ts` does not change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-async-feedback`: adds the toast requirement.
- `fill-up-entry-ui`: the receipt-upload failure toast stays until dismissed.

## Impact

`src/frontend` only: `components/Toast.tsx`, the two error toasts that passed a duration (`routes/FillUpDetail.tsx`, and the receipt failure in `routes/NewFillUp.tsx` and `routes/EditFillUp.tsx`), and tests in `tests/frontend`.
