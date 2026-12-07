## Why

The edit form shows a vehicle select, but neither the form nor `PUT /api/fill-ups/{id}` changes the vehicle: the save succeeds and the old vehicle stays. The form also never sends `totalCost`, and the API doesn't recompute it, so changing gallons or price leaves the total stale. That stale total then feeds cost per mile and the stats.

## What Changes

- `PUT /api/fill-ups/{id}` accepts `vehicleId`. When it names a vehicle in the caller's household, the fill-up moves to that vehicle; otherwise the response is 400 with a validation problem document keyed `vehicleId` ("Vehicle not found"), as on create.
- The edit form sends `vehicleId`.
- The edit form takes total price and price per gallon, as the new form does, and shows gallons as calculated. When either is changed, it sends `totalCost`, `pricePerGallon` and the derived `gallons` (total ÷ price, 3 decimal places). When neither is changed, it sends none of the three, so stored values (for example exact gallons from a YNAB memo) are kept.

Out of scope: the API recomputing totals (it still stores what it is sent), validation of other fields on update, and updating an already-synced YNAB transaction's amount (tracked behaviour of `ynab-push-sync` is unchanged).

Changed request shape: `PUT /api/fill-ups/{id}` gains the optional `vehicleId` field (backward compatible). `src/frontend/src/lib/types.ts` doesn't change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `fill-up-records`: the partial update can change the vehicle, within the household.
- `fill-up-entry-ui`: the edit form changes the vehicle and keeps total cost consistent.

## Impact

`src/GasTracker/GasTracker.Api/Endpoints/FillUpEndpoints.cs`, `src/frontend/src/routes/EditFillUp.tsx`, integration tests (including `HouseholdIsolationTests`), and a new frontend test.
