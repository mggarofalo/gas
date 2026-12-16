# fill-up-records Specification

## Purpose

Covers fill-up records under `/api/fill-ups`: creating, listing, reading, partly updating and deleting a fill-up, the fields a fill-up holds, and the fuel economy values derived from it at read time (trip miles, MPG and cost per mile). Receipt files are covered by `fill-up-receipts`, YNAB sending by `ynab-push-sync`, and Paperless archiving by `paperless-archival`.

## Requirements

### Requirement: Fill-up response shape
A fill-up response SHALL contain `id, vehicleId, vehicleLabel, date, odometerMiles, gallons, pricePerGallon, totalCost, octaneRating, stationName, stationAddress, latitude, longitude, receiptUrl, tripMiles, mpg, costPerMile, paperlessSyncStatus, paperlessSyncedAt, paperlessSyncError, ynabSyncStatus, ynabSyncError, ynabAccountId, ynabAccountName, ynabCategoryId, ynabCategoryName, notes, createdAt`. `date` SHALL be `yyyy-MM-dd`, and `createdAt` and `paperlessSyncedAt` ISO 8601 round-trip strings.

#### Scenario: Date format
- **WHEN** a client reads a fill-up dated 30 November 2026
- **THEN** `date` is `2026-11-30`

#### Scenario: Failed YNAB send
- **WHEN** a client reads a fill-up whose last YNAB send failed with "YNAB API token is invalid or revoked"
- **THEN** `ynabSyncStatus` is `failed` and `ynabSyncError` is "YNAB API token is invalid or revoked"

### Requirement: Receipt link and hidden fields
`receiptUrl` SHALL be `/api/fill-ups/{id}/receipt` when a receipt is stored and null otherwise. The YNAB transaction id and the Paperless document id SHALL NOT be in the fill-up response.

#### Scenario: Fill-up with a receipt
- **WHEN** a client reads a fill-up that has a stored receipt
- **THEN** `receiptUrl` is `/api/fill-ups/{id}/receipt`

### Requirement: Stored precision
Gallons SHALL be stored with 3 decimal places (up to 8 digits), price per gallon with 3 (up to 6 digits), total cost with 2 (up to 8 digits), and latitude and longitude with 7 (up to 10 digits). Station name SHALL be at most 200 characters, station address at most 500, and the receipt path at most 500.

#### Scenario: Gallons rounding
- **WHEN** a fill-up is saved with gallons 10.12345
- **THEN** it is stored and read back as 10.123

### Requirement: Creating a fill-up
`POST /api/fill-ups` SHALL accept `multipart/form-data` with `vehicleId, date, odometerMiles, gallons, pricePerGallon, stationName` and optional `totalCost, octaneRating, stationAddress, latitude, longitude, notes, ynabAccountId, ynabAccountName, ynabCategoryId, ynabCategoryName, receipt`. A valid request SHALL save the fill-up, then handle the receipt, then try a YNAB send, and return 201 with the fill-up and a `Location` of `/api/fill-ups/{id}`. A failed YNAB send SHALL NOT fail the request.

#### Scenario: Minimal fill-up
- **WHEN** a client posts vehicle, date `2026-11-30`, odometer 45210, gallons 11.234, price 3.299 and station "Costco"
- **THEN** the response is 201, `paperlessSyncStatus` is `none`, and `receiptUrl` is null

#### Scenario: YNAB is down
- **WHEN** YNAB sync is enabled and the YNAB API returns 500 during the send
- **THEN** the response is still 201 and the fill-up's `ynabSyncStatus` reflects the failed send

### Requirement: Fill-up validation on create
On create, `vehicleId` SHALL be a non-empty GUID, `date` non-empty, and `odometerMiles`, `gallons` and `pricePerGallon` greater than 0. `stationName` SHALL be non-empty and at most 200 characters, and `stationAddress` at most 500. Latitude SHALL be from -90 to 90 and longitude from -180 to 180, and each SHALL be given only with the other. The octane rating SHALL be empty or one of 87, 89, 91, 93. A broken rule SHALL return 400 with a validation problem document keyed by field name.

#### Scenario: Latitude without longitude
- **WHEN** a client posts `latitude` 38.9 and no `longitude`
- **THEN** the response is 400 with the message "Longitude required when latitude is provided"

#### Scenario: Zero gallons
- **WHEN** `gallons` is 0
- **THEN** the response is 400 with a `Gallons` entry

### Requirement: Fill-up vehicle must exist
After the field rules pass, the vehicle SHALL exist in the caller's household, or the response SHALL be 400 with a validation problem document whose `vehicleId` entry is "Vehicle not found".

#### Scenario: Unknown vehicle
- **WHEN** `vehicleId` is a GUID with no vehicle in the household
- **THEN** the response is 400 with `vehicleId` "Vehicle not found"

### Requirement: Unparseable form values
On create and update, a form value that cannot be parsed as its type SHALL fail the request with 500, and nothing SHALL be saved.

#### Scenario: Unparseable number
- **WHEN** `odometerMiles` is `abc`, or `vehicleId` is missing or not a GUID
- **THEN** the request fails with 500 and no fill-up is saved

### Requirement: Create defaults
When `totalCost` is missing or empty, the total cost SHALL be `gallons × pricePerGallon` rounded to 2 decimal places. When `octaneRating` is missing or empty, the fill-up SHALL take the vehicle's octane rating, which may be null. Empty YNAB override fields SHALL be stored as null.

#### Scenario: Total cost computed
- **WHEN** a client posts gallons 10.5 and price 3.299 with no `totalCost`
- **THEN** `totalCost` is 34.64

#### Scenario: Octane from vehicle
- **WHEN** the vehicle's octane rating is 91 and the form has no `octaneRating`
- **THEN** the fill-up's `octaneRating` is 91

### Requirement: Listing fill-ups
`GET /api/fill-ups` SHALL accept `vehicleId`, `startDate`, `endDate`, `page`, `pageSize`, `sortBy` and `sortDir`. `startDate` and `endDate` SHALL include fill-ups on those dates. The response SHALL be `{ items, page, pageSize, totalCount }`, where `totalCount` counts all matches before paging.

#### Scenario: Date range
- **WHEN** a client asks for `startDate=2026-01-01&endDate=2026-01-31`
- **THEN** only fill-ups dated 1 to 31 January 2026, inclusive, are returned

#### Scenario: Filter names the web app sends
- **WHEN** a client sends `dateFrom` and `dateTo` instead of `startDate` and `endDate`
- **THEN** the date filter is not applied

### Requirement: Fill-up paging and sorting
`page` SHALL default to 1. `pageSize` SHALL default to 25 and be clamped to 1 to 100; the response's `pageSize` is the clamped value. `sortBy` SHALL be one of `date`, `odometer`, `gallons`, `total` (case-insensitive), and `sortDir` one of `asc`, `desc`. Any other value or pair SHALL sort by date, newest first.

#### Scenario: Page size over the limit
- **WHEN** a client asks for `pageSize=500`
- **THEN** at most 100 items are returned and `pageSize` is 100

#### Scenario: Unknown sort
- **WHEN** a client asks for `sortBy=station`
- **THEN** the items are sorted by date, newest first

### Requirement: Reading one fill-up
`GET /api/fill-ups/{id}` SHALL return 200 with the fill-up, or 404 when it does not exist in the household.

#### Scenario: Unknown id
- **WHEN** a client requests an id that does not exist
- **THEN** the response is 404

### Requirement: Partial update
`PUT /api/fill-ups/{id}` SHALL accept `multipart/form-data`. For each of `date, odometerMiles, gallons, pricePerGallon, totalCost, stationName, stationAddress, notes, ynabAccountId, ynabAccountName` that is present, it SHALL replace the stored value; `ynabAccountId` and `ynabAccountName` SHALL become null when sent empty. An optional `receipt` file is handled as in `fill-up-receipts`. It SHALL return 200 with the fill-up, or 404 when it does not exist.

#### Scenario: Clear the address
- **WHEN** a client sends `stationAddress` as an empty string
- **THEN** the stored address becomes an empty string

### Requirement: Limits of the partial update
`latitude`, `longitude` and `octaneRating` SHALL change only when sent non-empty, so they cannot be cleared. A `vehicleId` naming a vehicle of the caller's household SHALL move the fill-up to that vehicle; any other `vehicleId` SHALL get 400 with a validation problem document whose `errors.vehicleId` is "Vehicle not found", and nothing is saved. The YNAB category SHALL NOT be changeable. The update SHALL NOT run the create validation rules and SHALL NOT recompute the total cost.

#### Scenario: Edit gallons only
- **WHEN** a client sends only `gallons=12.000` for a fill-up with total cost 40.00
- **THEN** gallons becomes 12.000 and total cost stays 40.00

#### Scenario: Vehicle in the form
- **WHEN** a client sends `vehicleId` set to another vehicle of the household
- **THEN** the response is 200 and the fill-up belongs to that vehicle

#### Scenario: Vehicle of another household
- **WHEN** a client sends `vehicleId` set to a vehicle of another household, or a value that isn't a vehicle id
- **THEN** the response is 400 with `errors.vehicleId` "Vehicle not found", and the fill-up is unchanged

#### Scenario: No rule checks on update
- **WHEN** a client sends `gallons=-5` or an empty `stationName`
- **THEN** the value is saved and the response is 200

### Requirement: Deleting a fill-up
`DELETE /api/fill-ups/{id}` SHALL delete the stored receipt object, if any, then delete the fill-up and return 204. It SHALL NOT change the YNAB transaction or the Paperless document. It SHALL return 404 when the fill-up does not exist.

#### Scenario: Delete with receipt
- **WHEN** a client deletes a fill-up that has a receipt
- **THEN** the receipt object is removed from storage, the fill-up is gone, and the response is 204

#### Scenario: Storage fails during delete
- **WHEN** the receipt object cannot be deleted
- **THEN** the request fails with 500 and the fill-up is kept

### Requirement: Trip miles
A fill-up's trip miles SHALL be its odometer reading minus the odometer of the previous fill-up of the same vehicle. The previous fill-up is the one with the latest date before this fill-up's date, or on the same date with a lower odometer; ties on date are broken by the higher odometer. Trip miles SHALL be null when there is no previous fill-up. Trip miles SHALL be computed at read time, never stored, and SHALL ignore list filters.

#### Scenario: Two fill-ups
- **WHEN** a vehicle has fill-ups at 45,000 miles on 1 March and 45,320 miles on 8 March
- **THEN** the 8 March fill-up has `tripMiles` 320 and the 1 March fill-up has null

#### Scenario: Same day
- **WHEN** a vehicle has two fill-ups on the same date at 45,000 and 45,150 miles
- **THEN** the 45,150 fill-up has `tripMiles` 150

### Requirement: Fuel economy guard
MPG SHALL be `tripMiles ÷ gallons` rounded to 2 decimal places, but only when trip miles is from 1 to 600 and gallons is above 0, and only when the result is above 0 and at most 50; otherwise MPG SHALL be null. Cost per mile SHALL be `totalCost ÷ tripMiles` rounded to 2 decimal places, and SHALL be null whenever MPG is null. Trip miles SHALL be returned as computed even when the guard nulls MPG.

#### Scenario: Normal tank
- **WHEN** trip miles is 320, gallons 10.000 and total cost 33.00
- **THEN** `mpg` is 32.00 and `costPerMile` is 0.10

#### Scenario: Missed fill-up
- **WHEN** trip miles is 650
- **THEN** `tripMiles` is 650, and `mpg` and `costPerMile` are null

#### Scenario: Implausible MPG
- **WHEN** trip miles is 300 and gallons is 5.000 (60 MPG)
- **THEN** `mpg` and `costPerMile` are null

#### Scenario: Odometer went backwards
- **WHEN** trip miles is -20
- **THEN** `mpg` and `costPerMile` are null

### Requirement: Sync status values
`paperlessSyncStatus` SHALL be one of `none`, `pending`, `synced`, `failed` and default to `none`. `ynabSyncStatus` SHALL be one of `none`, `pending`, `synced`, `failed` and default to `none`.

#### Scenario: New fill-up without integrations
- **WHEN** a fill-up is created with no receipt while YNAB is not configured
- **THEN** both statuses are `none`
