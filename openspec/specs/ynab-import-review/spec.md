# ynab-import-review Specification

## Purpose

Covers the YNAB import review queue under `/api/ynab/imports`: pulling YNAB transactions that look like fuel purchases into a queue, listing and editing them, approving them into fill-ups or dismissing them, resetting the pull, and the vehicle memo mappings under `/api/vehicle-memo-mappings` that resolve a memo's vehicle name to a vehicle.

## Requirements

### Requirement: Pulling transactions into the queue
`POST /api/ynab/imports/pull` SHALL accept an optional body `{ sinceDate }` (`yyyy-MM-dd`). It SHALL read transactions from the saved plan, limited to the saved default account when one is set. It SHALL return 200 with `{ newImports, skipped, errors, errorMessages }`. Without a settings row or a saved plan it SHALL return 400 with `{ error: "YNAB is not configured with a plan" }`. A YNAB error or an undecryptable token SHALL return 400 with `{ error }` holding the message.

#### Scenario: Not configured
- **WHEN** the household has no settings or no saved plan
- **THEN** the response is 400 with `{ error: "YNAB is not configured with a plan" }`

#### Scenario: YNAB rejects the token
- **WHEN** YNAB answers 401 during the pull
- **THEN** the response is 400 with `{ error: "YNAB API token is invalid or revoked" }`

#### Scenario: Bad date
- **WHEN** `sinceDate` is `yesterday`
- **THEN** the request fails with 500

### Requirement: Delta and date-based pulls
Without `sinceDate`, a pull SHALL ask YNAB only for changes since the stored server knowledge, or for all transactions when none is stored. With `sinceDate`, it SHALL ask for transactions on or after that date and ignore the stored server knowledge. After every successful pull it SHALL store YNAB's new server knowledge.

#### Scenario: First pull
- **WHEN** a household with a plan and no stored server knowledge pulls
- **THEN** all non-deleted transactions of the plan (or the default account) are considered and the server knowledge is stored

#### Scenario: Delta pull
- **WHEN** the household pulls again with no body
- **THEN** only transactions changed since the stored server knowledge are considered

### Requirement: Transactions the pull always skips
For each non-deleted transaction, the pull SHALL skip it, counting it in `skipped`, when it was created by GAS (see `ynab-push-sync`); when its id is already in the household's queue with any status, or is the YNAB transaction id of one of the household's fill-ups; or when its amount is 0 or positive.

#### Scenario: Refund
- **WHEN** a transaction has amount +$20.00
- **THEN** it is skipped

#### Scenario: Dismissed earlier
- **WHEN** a transaction's id is in the queue as `dismissed` and a full pull runs
- **THEN** it is skipped and stays dismissed

### Requirement: Fuel purchase test
An outflow SHALL be queued when its memo parses. When the memo does not parse, it SHALL be queued only when its category is the saved default category and its absolute amount is from $5.00 to $250.00; otherwise it SHALL be skipped. A queued transaction SHALL become a `pending` import with its id, date, payee (or "Unknown"), amount in milliunits and memo, stamped with the household that owns the YNAB connection.

#### Scenario: Category match with a plausible amount
- **WHEN** a transaction of -$42.10 in the default category has the memo "weekly"
- **THEN** it is queued with no parsed fields

#### Scenario: Category match with an implausible amount
- **WHEN** a transaction of -$300.00 in the default category has an unparseable memo
- **THEN** it is skipped

#### Scenario: Parseable memo outside the category
- **WHEN** a transaction in another category has the memo `Civic, $3.299, 45210`
- **THEN** it is queued

### Requirement: Parsed fields on pull
When a queued transaction's memo parses, the import SHALL take the parsed vehicle name, octane, price and odometer. Gallons SHALL be the parsed gallons, or else the absolute amount ÷ price rounded to 3 decimal places. When the household has a memo mapping whose name equals the parsed vehicle name exactly, the import's vehicle SHALL be set from it.

#### Scenario: Gallons from amount
- **WHEN** a -$34.64 transaction has the memo `Civic, $3.299, 45210`
- **THEN** the import has price 3.299, odometer 45210 and gallons 10.500

#### Scenario: Mapped vehicle
- **WHEN** the memo name "Civic" is mapped to vehicle V
- **THEN** the import's vehicle is V

### Requirement: Listing imports
`GET /api/ynab/imports` SHALL accept `status` (default `pending`), `page` (default 1) and `pageSize` (default 50, clamped to 1 to 200). It SHALL return `{ items, page, pageSize, totalCount }` for the household's imports whose status equals `status` exactly, newest date first. Each item SHALL be `{ id, ynabTransactionId, date, payeeName, amountMilliunits, memo, gallons, pricePerGallon, octaneRating, odometerMiles, vehicleName, vehicleId, status }`.

#### Scenario: Status "all"
- **WHEN** a client asks for `status=all`
- **THEN** the list is empty, because no import has the status `all`

### Requirement: Listing re-parses incomplete imports
Before answering, the list SHALL look at the household's imports of the requested status that lack a price, odometer, vehicle or gallons (null or 0). For each that lacks a price or odometer and whose memo parses, it SHALL fill a missing vehicle name and octane, and replace price, odometer and gallons with any parsed values. These updates SHALL be saved.

#### Scenario: Parser improved since the pull
- **WHEN** an import has a memo that now parses but no stored price
- **THEN** the next list returns it with the parsed price, and the change is stored

### Requirement: Listing fills vehicles and gallons
For the same incomplete imports, the list SHALL set a missing vehicle when the vehicle name matches a memo mapping, and SHALL set missing gallons to the absolute amount ÷ price, rounded to 3 decimal places, when the price is above 0. These updates SHALL be saved.

#### Scenario: Mapping added after the pull
- **WHEN** an import has vehicle name "Civic" and no vehicle, and "Civic" is now mapped to V
- **THEN** the next list returns it with vehicle V, and the change is stored

### Requirement: Editing an import
`PUT /api/ynab/imports/{id}` SHALL accept `{ gallons, pricePerGallon, octaneRating, odometerMiles, vehicleId }` and replace all five values, so a null clears one. It SHALL return 200 with the import. It SHALL return 404 for an unknown import, 400 with `{ error: "Import is not pending" }` when it is not `pending`, and 400 with `{ error: "Vehicle not found" }` when `vehicleId` is not a vehicle of the household. Values SHALL NOT be range-checked here.

#### Scenario: Fix the odometer
- **WHEN** a client sends the import's values with `odometerMiles` 45210
- **THEN** the response is 200 with odometer 45210

#### Scenario: Approved import
- **WHEN** a client edits an `approved` import
- **THEN** the response is 400 with `{ error: "Import is not pending" }`

### Requirement: Approving one import
`POST /api/ynab/imports/{id}/approve` SHALL create a fill-up from a `pending` import, mark the import `approved`, and return 200 with `{ fillUpId }`. It SHALL return 404 for an unknown import, 400 with `{ error: "Import is not pending" }` for one that is not pending, and 400 with `{ error: "Vehicle not found" }` when the vehicle no longer exists in the household.

#### Scenario: Complete import
- **WHEN** a client approves a pending import of -$34.64 at "Costco" with all fields set
- **THEN** the response is 200 with the new `fillUpId`, and the import is `approved`

### Requirement: Approval needs complete fields
An import SHALL have a vehicle, gallons above 0, price above 0 and odometer above 0 to be approved. Otherwise the response SHALL be 400 with `{ error }` set to the first that applies of "Vehicle is required", "Gallons must be > 0", "Price per gallon must be > 0" and "Odometer miles must be > 0", and nothing SHALL be created.

#### Scenario: Missing vehicle
- **WHEN** the import has no vehicle
- **THEN** the response is 400 with `{ error: "Vehicle is required" }` and nothing is created

### Requirement: Fill-up created from an import
The fill-up SHALL have the import's vehicle, date, odometer, gallons, price and octane; total cost equal to the absolute amount in dollars; station name equal to the payee; the import's YNAB transaction id; and YNAB status `synced`. It SHALL have no receipt and Paperless status `none`.

#### Scenario: Approved values
- **WHEN** a pending import of -$34.64 at "Costco" is approved
- **THEN** the fill-up has total cost 34.64, station "Costco" and `ynabSyncStatus` `synced`

### Requirement: Approving every complete import
`POST /api/ynab/imports/approve-all` SHALL approve, as above, each of the household's `pending` imports that has a vehicle, gallons above 0, price above 0 and odometer above 0, skipping any whose vehicle no longer exists, and return 200 with `{ approved }`, the number approved.

#### Scenario: Mixed queue
- **WHEN** 3 pending imports are complete and 2 lack an odometer
- **THEN** the response is `{ approved: 3 }` and the 2 stay pending

### Requirement: Dismissing an import
`DELETE /api/ynab/imports/{id}` SHALL set the import's status to `dismissed` and return 204, whatever its current status. A dismissed import SHALL stay in the queue, so later pulls skip its transaction. It SHALL return 404 for an unknown import.

#### Scenario: Dismiss a non-fuel purchase
- **WHEN** a client dismisses a pending import
- **THEN** the response is 204 and the import is `dismissed`

### Requirement: Resetting the pull
`POST /api/ynab/imports/reset` SHALL clear the household's stored server knowledge, delete its `pending` imports, keep its `approved` and `dismissed` imports, and return 200 with `{ cleared }`, the number deleted.

#### Scenario: Reset then pull
- **WHEN** a household with 4 pending and 2 dismissed imports resets and pulls again
- **THEN** the reset returns `{ cleared: 4 }`, and the next pull reads all transactions, skips the 2 dismissed ones and re-queues the rest that qualify

### Requirement: Listing and deleting memo mappings
`GET /api/vehicle-memo-mappings` SHALL list the household's mappings as `{ id, memoName, vehicleId, vehicleLabel }`, ordered by memo name. `DELETE /api/vehicle-memo-mappings/{id}` SHALL delete a mapping and return 204, or 404 when it does not exist. Deleting a vehicle row SHALL delete its mappings.

#### Scenario: Delete a mapping
- **WHEN** a client deletes a mapping
- **THEN** the response is 204 and it no longer appears in the list

### Requirement: Saving a memo mapping
`PUT /api/vehicle-memo-mappings` SHALL accept `{ memoName, vehicleId }` and create the mapping, or repoint the existing one with that exact name. It SHALL return 200 with `{ mapped: true, importsUpdated }`. A blank `memoName` SHALL get 400 with `{ error: "memoName is required" }`, and a vehicle outside the household 400 with `{ error: "Vehicle not found" }`.

#### Scenario: Repoint
- **WHEN** "Civic" is mapped to V1 and a client maps "Civic" to V2
- **THEN** one mapping exists, pointing at V2; imports that already had V1 keep V1

### Requirement: Mapping applies to waiting imports
Saving a mapping SHALL set the vehicle on the household's `pending` imports that have that exact vehicle name and no vehicle, and report how many in `importsUpdated`.

#### Scenario: Map a name
- **WHEN** 2 pending imports have vehicle name "Civic" and no vehicle, and a client maps "Civic" to V
- **THEN** the response is `{ mapped: true, importsUpdated: 2 }` and both imports now have vehicle V

### Requirement: Memo name matching
Memo names SHALL be at most 200 characters, unique per household, and compared exactly, with no trimming or case-folding.

#### Scenario: Case differs
- **WHEN** "Civic" is mapped and a memo names "civic"
- **THEN** the mapping does not apply
