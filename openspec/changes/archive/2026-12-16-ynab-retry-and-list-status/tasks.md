## 1. Refactor

- [x] 1.1 Move `SyncBadge` out of `FillUpDetail.tsx` into `src/frontend/src/components/SyncBadge.tsx` (behaviour unchanged; tests still green)

## 2. API

- [x] 2.1 Add `YnabSyncError` to `FillUpDto` and `Mappings.ToDto`; `MappingsTests` checks it is mapped

## 3. Web app

- [x] 3.1 Add `ynabSyncError` to `FillUp` in `types.ts`; `SyncBadge` colours `failed` red and takes a `title`; `tests/frontend/components/SyncBadge.test.tsx` covers the colours
- [x] 3.2 Detail page shows the YNAB error and offers "Retry YNAB Sync" / "Check YNAB Again", calls the sync endpoint, reloads and toasts the outcome; `tests/frontend/routes/FillUpDetail.test.tsx` covers failed, pending, synced and the retry outcomes
- [x] 3.3 List flags `failed` and `pending` fill-ups in the table and cards with the error as tooltip; `tests/frontend/routes/FillUps.test.tsx` covers flagged and unflagged rows
- [x] 3.4 Update `docs/design` where it describes the fill-up response or detail page
