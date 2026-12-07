## 1. Backfill

- [x] 1.1 `YnabBackfillEndpoints` sets `YnabTransactionId = tx.Id` and `YnabSyncStatus = "synced"` on new fill-ups, and skips a transaction already linked to a fill-up; integration tests in `tests/GasTracker.Tests/Integration/YnabBackfillEndpointTests.cs` cover the link, ynab-sync afterwards making no YNAB call, and the linked-transaction skip
- [x] 1.2 Mark a pending import of a backfilled transaction `approved` in the same save; integration test runs a pending import, backfill, then approve-all
