## Why

The `/fill-ups` page sends its date range as `dateFrom` and `dateTo`, but `GET /api/fill-ups` reads `startDate` and `endDate`. The filter is silently ignored and the list shows every date.

## What Changes

- The fill-up list sends the from and to dates as `startDate` and `endDate`, so the API applies them (inclusive, as the `fill-up-records` spec already says).

Out of scope: the API, whose parameter names stay `startDate` and `endDate` (the `fill-up-records` spec is unchanged); other list behaviour.

No endpoint's request or response shape changes; `src/frontend/src/lib/types.ts` doesn't change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-pages`: the fill-up list's date filter now takes effect.

## Impact

`src/frontend/src/routes/FillUps.tsx` and a new `tests/frontend/routes/FillUps.test.tsx`.
