## Why

The dashboard's "MPG Trend" and "Price per Gallon" charts request the first page of 20 fill-ups sorted by date ascending, which is the 20 oldest. Once a household has more than 20 fill-ups, the charts stop showing anything recent.

## What Changes

- The charts request the 20 newest fill-ups (date descending) and plot them oldest to newest, so time still runs left to right.

Out of scope: the number of points, the API, and the "Recent Fill-Ups" table.

No endpoint's request or response shape changes; `src/frontend/src/lib/types.ts` doesn't change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-pages`: the dashboard charts show the most recent fill-ups.

## Impact

`src/frontend/src/routes/Dashboard.tsx` and `tests/frontend/routes/Dashboard.test.tsx`.
