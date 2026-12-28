## MODIFIED Requirements

### Requirement: Creating a fill-up
`POST /api/fill-ups` SHALL accept `multipart/form-data` with `vehicleId, date, odometerMiles, gallons, pricePerGallon, stationName` and optional `id, totalCost, octaneRating, stationAddress, latitude, longitude, notes, ynabAccountId, ynabAccountName, ynabCategoryId, ynabCategoryName, receipt`. A valid request SHALL save the fill-up, handle the receipt, try a YNAB send, and return 201 with the fill-up and a `Location` of `/api/fill-ups/{id}`. A failed YNAB send SHALL NOT fail the request.

#### Scenario: Minimal fill-up
- **WHEN** a client posts vehicle, date `2026-11-30`, odometer 45210, gallons 11.234, price 3.299 and station "Costco"
- **THEN** the response is 201, `paperlessSyncStatus` is `none`, and `receiptUrl` is null

#### Scenario: YNAB is down
- **WHEN** YNAB sync is enabled and the YNAB API returns 500 during the send
- **THEN** the response is still 201 and the fill-up's `ynabSyncStatus` reflects the failed send

## ADDED Requirements

### Requirement: Client-chosen fill-up id
When `POST /api/fill-ups` has an `id`, the saved fill-up SHALL have that id; without one the server SHALL choose the id as before. An `id` that is not a GUID, or is the all-zero GUID, SHALL return 400 with a validation problem document whose `id` entry is "Id must be a non-empty GUID", and nothing SHALL be saved.

#### Scenario: Client-chosen id
- **WHEN** a client posts a valid fill-up with `id` `3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b` that no fill-up has
- **THEN** the response is 201 and the fill-up's `id` is `3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b`

#### Scenario: No id
- **WHEN** a client posts a valid fill-up without `id`, twice
- **THEN** both responses are 201 and two fill-ups with server-chosen ids exist

#### Scenario: Zero id
- **WHEN** a client posts `id` `00000000-0000-0000-0000-000000000000`
- **THEN** the response is 400 with an `id` entry and no fill-up is saved

### Requirement: Repeated create
A valid `POST /api/fill-ups` whose `id` is already a fill-up in the caller's household, with the same vehicle, date, odometer, gallons, price per gallon and total cost, SHALL return 200 with the stored fill-up. It SHALL NOT save a second fill-up, change the stored one, store a receipt, or call YNAB. The request's decimals SHALL be rounded to the stored precision before comparing, and no other field SHALL be compared.

#### Scenario: Save pressed again after a lost response
- **WHEN** a client posts a fill-up with an `id`, receives 201, and posts the same form again
- **THEN** the second response is 200 with the same fill-up, one fill-up exists, and YNAB received nothing for the second request

#### Scenario: Unrounded repeat
- **WHEN** a fill-up was created with `id` X and gallons 11.2344, stored as 11.234, and the same request is repeated
- **THEN** the response is 200

### Requirement: Repeat during the first request
The API SHALL recognise a repeated create from the database's rejection of the duplicate id, not from a lookup before saving, so that a repeat is also refused a second fill-up and a YNAB call while the first request is still waiting on its YNAB send.

#### Scenario: First request still waiting on YNAB
- **WHEN** a client posts a fill-up with an `id`, and posts it again while the first request's YNAB send has not answered
- **THEN** the second response is 200 with the fill-up as stored so far, one fill-up exists, and YNAB receives one create in total

### Requirement: Create id conflicts
A valid `POST /api/fill-ups` whose `id` is one of the caller's fill-ups with a different vehicle, date, odometer, gallons, price per gallon or total cost SHALL return 409 with `{ "error": "<message>" }`, and the stored fill-up SHALL NOT change. The message SHALL be "A fill-up with this id already exists with different details. If you already saved this fill-up, edit it from the fill-up list."

#### Scenario: Amount corrected before the second Save
- **WHEN** a fill-up exists with `id` X and total cost 41.20, and a client posts `id` X with total cost 42.10
- **THEN** the response is 409 with the `error` message, and the stored total cost is still 41.20
