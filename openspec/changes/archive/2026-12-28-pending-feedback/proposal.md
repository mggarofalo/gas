## Why

When a person presses Save, the button fades to half strength, loses keyboard focus and nothing else happens until the server answers. `POST /api/fill-ups` waits for the YNAB push before it responds, so that can last many seconds and looks like a hang. Row actions are worse: Deactivate and Reactivate on the vehicles page show nothing at all, and approving one YNAB import disables Approve and Dismiss on every row.

## What Changes

- A button whose action is running shows a spinner and a pending label at full colour, is marked `aria-disabled` rather than `disabled` so it keeps focus, and ignores further presses. Form fields stay editable.
- A save that is still running after 3 seconds says "Still saving…" under the button, and after 15 seconds "Taking longer than usual. Keep this page open."
- Row actions show the pending state on the pressed button only: Approve and Dismiss on the YNAB imports page, Deactivate and Reactivate on the vehicles page. Other rows stay usable.
- "View Receipt" and "Use Current Location" show the same pending state while they work.
- The YNAB retry button on the fill-up detail page is pending rather than disabled during the call.

Out of scope: where a failed save reports its error, saving while offline and the YNAB outcome of a new fill-up (change `save-outcome`); loading, failed-load and paging states (`query-states`, `keep-previous-page`); toasts (`toast-live-region`); optimistic updates; any backend change.

No endpoint's request or response shape changes, so `src/frontend/src/lib/types.ts` does not change. No EF migration or data backfill.

## Capabilities

### New Capabilities

- `web-async-feedback`: how the web app shows that an action is running, has succeeded or has failed, the same way on every page. This change adds the pending-button, slow-save and row-action requirements; later changes add the rest.

### Modified Capabilities

- `web-pages`: the YNAB retry on the fill-up detail page is pending, not disabled, during the call.

## Impact

`src/frontend` only: `components/Button.tsx`, a new `lib/useSlowPending.ts` and `components/SlowPendingNotice.tsx`, a new `lib/usePendingVariables.ts`, every route with a form or a row action, and tests in `tests/frontend`.
