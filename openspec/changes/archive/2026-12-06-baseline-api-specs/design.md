# Design

## Context

The specs were written by reading every endpoint, service, entity configuration and migration under `src/GasTracker`, and the tests under `tests/GasTracker.Tests`. `docs/design/` was used for vocabulary but not trusted for facts, because parts of it are out of date. For example, it still describes a presigned-URL redirect for receipts and the old `{gallons}gal @ ...` push memo.

## Decisions

### Specs state current behaviour

Each requirement says what the code does now, including behaviour that looks like a bug. That gives a later fix a delta to write against: the fix changes the requirement, and the review sees the behaviour change. The alternative, writing the intended behaviour, would make the baseline disagree with the code from day one and hide which specs are aspirational.

### Capability boundaries follow the code

Each capability maps to one endpoint group or service, so a typical change touches one or two specs:

- `fill-up-records` and `fill-up-receipts` both live in `FillUpEndpoints`, but receipts also own storage and replacement safety, which change for different reasons.
- `ynab-memo-parsing` is its own capability because pull, the import list and backfill all call `MemoParser`.
- `ynab-push-sync` owns the GAS-reference rule, which pull and backfill also depend on.

### Web app in a separate change

The web app's flows are specified in a second change and PR, to keep each review under about 15 capabilities.

## Suspected bugs

These are specified as current behaviour. None is fixed here.

1. `POST /api/fill-ups` saves the fill-up before checking the receipt. An invalid receipt returns 400, but the fill-up stays saved, without a receipt and without a YNAB send (`fill-up-receipts`, "Receipt on create").
2. `POST /api/fill-ups` and `PUT /api/fill-ups/{id}` parse form fields with `Guid.Parse`, `int.Parse` and `decimal.Parse`. A missing or malformed value returns 500 instead of 400.
3. `PUT /api/fill-ups/{id}` runs no validation, never recomputes the total cost, cannot clear latitude, longitude or octane, and ignores `vehicleId` and `ynabCategoryId`.
4. `POST /api/ynab/imports/pull` and the backfill parse `sinceDate` with `DateOnly.Parse` outside the error handling, so a bad date returns 500.
5. `GET /api/ynab/imports?status=all` returns nothing, because the API has no "all" filter.
6. The YNAB lookup endpoints only catch `InvalidOperationException` and `HttpRequestException`, so a 60-second timeout returns 500.
7. `POST /api/admin/ynab-backfill` has no admin check. It also does not de-duplicate transactions within one run, and it imports a memo with no odometer as odometer 0.
8. A backfilled fill-up has YNAB status `none` and no transaction id. Calling `POST /api/fill-ups/{id}/ynab-sync` on it would find no GAS reference and post a second YNAB transaction for a purchase already in the budget.
9. `AllowedOrigins` is documented in `.env.example` as a comma-separated list, but the API passes the whole string as one origin.
10. With Paperless disabled, every receipt stays `pending` forever, so the status cannot tell "waiting" from "not configured".
11. `DELETE /api/settings/ynab` leaves the cached accounts and categories, and saving a different plan does not reset the stored server knowledge or the caches.

## Risks

- A spec may misstate a detail the code does differently. Mitigation: each scenario uses values taken from the code or its tests, and the reviewer can check a scenario against the file named in its capability.
