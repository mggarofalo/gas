## Why

Changing page or filter on the fill-up list or the YNAB imports page empties the list and, after a moment, shows a spinner where the rows were. The page jumps, the paging buttons move under the pointer, and a screen reader hears nothing about the new page.

## What Changes

- While the next page or a new filter is loading, the rows already on screen stay, dimmed, and their region is marked `aria-busy`. They are replaced when the new rows arrive.
- The page indicator ("2 / 5") is a polite live region that reads "Page 2 of 5".

Out of scope: prefetching the next page; infinite scroll; keeping rows when the new load fails (the error panel from `query-states` shows instead); the dashboard's vehicle filter.

No endpoint's request or response shape changes, so `src/frontend/src/lib/types.ts` does not change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-async-feedback`: adds the paging and filtering requirement.

## Impact

`src/frontend` only: `routes/FillUps.tsx`, `routes/YnabImports.tsx`, and tests in `tests/frontend`.
