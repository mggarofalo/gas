# vehicles Specification

## Purpose

Covers the vehicles API under `/api/vehicles`: listing, reading, creating, partly updating, deactivating and reactivating a household's vehicles, and the vehicle fields and label that the rest of the app uses.

## Requirements

### Requirement: Vehicle fields and label
A vehicle SHALL have a year, make, model, optional notes, optional preferred octane rating, an active flag, and created and updated timestamps. Its label SHALL be `"{Year} {Make} {Model}"`. A vehicle response SHALL contain `id, year, make, model, notes, octaneRating, isActive, label, createdAt, updatedAt`.

#### Scenario: Label
- **WHEN** a vehicle has year 2019, make "Honda" and model "Civic"
- **THEN** its `label` is "2019 Honda Civic"

### Requirement: Listing vehicles
`GET /api/vehicles` SHALL return the household's active vehicles, ordered by year, then make, then model, all ascending. With `?active=false` it SHALL return all of the household's vehicles, active and inactive.

#### Scenario: Default list hides inactive vehicles
- **WHEN** a household has one active and one inactive vehicle and calls `GET /api/vehicles`
- **THEN** only the active vehicle is listed

#### Scenario: Include inactive
- **WHEN** the same household calls `GET /api/vehicles?active=false`
- **THEN** both vehicles are listed

### Requirement: Reading one vehicle
`GET /api/vehicles/{id}` SHALL return 200 with the vehicle, active or not, or 404 when no vehicle with that id exists in the household.

#### Scenario: Unknown id
- **WHEN** a client requests a vehicle id that does not exist
- **THEN** the response is 404

### Requirement: Creating a vehicle
`POST /api/vehicles` SHALL accept `{ year, make, model, notes?, octaneRating? }` as JSON. The year SHALL be from 1900 to 2100. Make and model SHALL be non-empty and at most 100 characters each. The octane rating SHALL be null or one of 87, 89, 91, 93. A valid request SHALL create an active vehicle in the caller's household and return 201 with the vehicle and a `Location` of `/api/vehicles/{id}`.

#### Scenario: Valid vehicle
- **WHEN** a client posts `{ year: 2019, make: "Honda", model: "Civic", octaneRating: 87 }`
- **THEN** the response is 201 with `isActive` true and `Location` `/api/vehicles/{new id}`

#### Scenario: Year out of range
- **WHEN** the year is 1899
- **THEN** the response is 400 with a validation problem document that has a `Year` entry

#### Scenario: Empty make
- **WHEN** make is an empty string
- **THEN** the response is 400 with a `Make` entry

#### Scenario: Unsupported octane
- **WHEN** the octane rating is 88
- **THEN** the response is 400 with the message "Octane must be 87, 89, 91, or 93"

### Requirement: Partial update
`PUT /api/vehicles/{id}` SHALL accept `{ year?, make?, model?, notes?, octaneRating? }`. Each field that is present and not null SHALL replace the stored value; a null or missing field SHALL leave the stored value unchanged. Present fields SHALL follow the same rules as on create. It SHALL return 200 with the updated vehicle, or 404 when the vehicle does not exist.

#### Scenario: Change only the model
- **WHEN** a client sends `{ model: "Civic Si" }`
- **THEN** only the model changes and the response is 200

#### Scenario: Null does not clear
- **WHEN** a client sends `{ notes: null, octaneRating: null }` for a vehicle with notes and octane 91
- **THEN** the notes and the octane rating stay as they were

#### Scenario: Validation runs before the lookup
- **WHEN** a client sends `{ year: 3000 }` for an id that does not exist
- **THEN** the response is 400, not 404

### Requirement: Deactivation instead of deletion
`DELETE /api/vehicles/{id}` SHALL set the vehicle's active flag to false and return 204. It SHALL NOT delete the row, so the vehicle's fill-ups keep it. A vehicle that has fill-ups SHALL NOT be hard-deletable at the database level. The endpoint SHALL return 404 when the vehicle does not exist.

#### Scenario: Deactivate
- **WHEN** a client deletes an active vehicle that has fill-ups
- **THEN** the response is 204, the vehicle has `isActive` false, and its fill-ups still show it

#### Scenario: Deactivate twice
- **WHEN** a client deletes an already inactive vehicle
- **THEN** the response is 204 and it stays inactive

### Requirement: Reactivation
`POST /api/vehicles/{id}/reactivate` SHALL set the vehicle's active flag to true and return 200 with the vehicle, or 404 when it does not exist.

#### Scenario: Reactivate
- **WHEN** a client reactivates an inactive vehicle
- **THEN** the response is 200 with `isActive` true and the vehicle appears in `GET /api/vehicles` again

### Requirement: Inactive vehicles still accept fill-ups through the API
The API SHALL NOT refuse a fill-up, an import update or an import approval because the vehicle is inactive.

#### Scenario: Fill-up for an inactive vehicle
- **WHEN** a client posts a valid fill-up whose `vehicleId` is an inactive vehicle of its household
- **THEN** the fill-up is created with 201
