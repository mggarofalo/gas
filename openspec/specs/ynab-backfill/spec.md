# ynab-backfill Specification

## Purpose

Covers `POST /api/admin/ynab-backfill`: a one-shot import of historical YNAB transactions straight into fill-ups, without the review queue, using a caller-supplied map from memo vehicle names to vehicles. It runs as a dry run unless told otherwise.

## Requirements

### Requirement: Backfill request and access
The endpoint SHALL accept `{ sinceDate?, vehicleMappings, defaultVehicleId?, dryRun }`, where `vehicleMappings` maps memo vehicle names to vehicle ids and `dryRun` defaults to true. Any signed-in member of the household SHALL be allowed to call it; there is no admin role check despite the path.

#### Scenario: Member calls backfill
- **WHEN** a signed-in user with role `Member` calls the endpoint with valid input
- **THEN** the request is processed

### Requirement: Backfill needs a YNAB plan and account
The endpoint SHALL return 400 with `{ error: "YNAB is not configured with a plan and account" }` when the household has no settings, no saved plan or no saved default account. When the token cannot be decrypted, it SHALL return 400 with the decryption message as `error`.

#### Scenario: No account saved
- **WHEN** the household has a plan but no default account
- **THEN** the response is 400 with `{ error: "YNAB is not configured with a plan and account" }`

### Requirement: Backfill vehicle checks
The endpoint SHALL return 400 with `{ error }` when `vehicleMappings` is missing or empty ("vehicleMappings is required (vehicle name -> UUID)"), when a mapped id is not a vehicle of the household ("Vehicle UUID '{id}' for '{name}' not found"), or when `defaultVehicleId` is set but not a vehicle of the household ("Default vehicle UUID '{id}' not found").

#### Scenario: Another household's vehicle
- **WHEN** `vehicleMappings` points "Civic" at a vehicle of another household
- **THEN** the response is 400 naming that UUID and "Civic"

### Requirement: Backfill reads the default account
The endpoint SHALL read the non-deleted transactions of the saved default account, on or after `sinceDate` when given. When the fetch fails with a YNAB error, it SHALL return 400 with `{ error: "Failed to fetch YNAB transactions: {message}" }`.

#### Scenario: Rate limited
- **WHEN** YNAB answers 429
- **THEN** the response is 400 with `{ error: "Failed to fetch YNAB transactions: YNAB API rate limit exceeded (200 requests/hour)" }`

### Requirement: Which transactions are backfilled
The endpoint SHALL ignore transactions created by GAS and those whose memo is empty or unparseable. Every other transaction SHALL count in `matched`. Unlike pull, the backfill SHALL NOT look at the category, the amount's sign or the household's memo mappings.

#### Scenario: Unparseable memo
- **WHEN** a transaction's memo is "groceries"
- **THEN** it is not counted in `matched`, `failed` or `skipped`

### Requirement: Backfill vehicle assignment
A matched transaction's vehicle SHALL be the `vehicleMappings` entry whose name equals the parsed vehicle name exactly. When the memo names an unmapped vehicle, the transaction SHALL count in `failed` with the error "Unmapped vehicle '{name}' in transaction {id}". When the memo names no vehicle, `defaultVehicleId` SHALL be used; without one, the transaction SHALL count in `failed`.

#### Scenario: Unmapped name
- **WHEN** a memo names "Truck" and `vehicleMappings` has only "Civic"
- **THEN** `failed` increases by one and `errors` holds "Unmapped vehicle 'Truck' in transaction {id}"

#### Scenario: No name, default given
- **WHEN** a memo is `$3.299, 45210` and `defaultVehicleId` is V
- **THEN** the transaction is assigned to V

### Requirement: Backfilled fill-up values
For each assigned transaction, total cost SHALL be the absolute amount in dollars, price the parsed price (or 0), odometer the parsed odometer (or 0), octane the parsed octane, and station the payee (or "Unknown"). Gallons SHALL be the parsed gallons, or else total cost ÷ price rounded to 3 decimal places, or 0 when there is no price. The fill-up's YNAB fields are set by "Backfilled fill-ups are linked to YNAB".

#### Scenario: No odometer in the memo
- **WHEN** a memo is `Civic, $3.299`
- **THEN** the fill-up is imported with odometer 0

### Requirement: Backfill warnings
The endpoint SHALL add a warning, but still import, when gallons is above 50, or the price is below $1.00 or above $10.00.

#### Scenario: Price warning
- **WHEN** a parsed price is 0.899
- **THEN** `warnings` holds a "price=$0.899 (<$1.00)" entry for that transaction and it is still imported

### Requirement: Backfill de-duplication
A transaction SHALL be skipped, counting in `skipped`, when the household already has a saved fill-up linked to that YNAB transaction id, or one with the same vehicle, date and odometer. Transactions in the same request SHALL NOT be checked against each other.

#### Scenario: Run twice
- **WHEN** the same backfill runs twice with `dryRun` false
- **THEN** the second run imports nothing and counts every transaction it imported before as `skipped`

#### Scenario: Transaction already linked
- **WHEN** a transaction's id is already the YNAB transaction id of a fill-up in the household, with a different odometer
- **THEN** the transaction is counted as `skipped` and no fill-up is added

### Requirement: Dry run
With `dryRun` true the endpoint SHALL save nothing and return a `preview` list with `{ date, station, vehicleName, vehicleId, gallons, pricePerGallon, totalCost, octane, mileage }` for each transaction that would be imported. With `dryRun` false it SHALL save all new fill-ups in one save and return `preview` null.

#### Scenario: Default dry run
- **WHEN** a client omits `dryRun`
- **THEN** nothing is saved and `preview` lists what would be imported

### Requirement: Backfill response
The response SHALL be 200 with `{ total, matched, imported, skipped, failed, dryRun, errors, warnings, preview }`. `total` SHALL count every transaction fetched, and `imported` those imported or, in a dry run, those that would be.

#### Scenario: Counts
- **WHEN** 10 transactions are fetched, 6 parse, 1 is unmapped, 2 already exist and 3 are new
- **THEN** the response has `total` 10, `matched` 6, `failed` 1, `skipped` 2 and `imported` 3

### Requirement: Backfilled fill-ups are linked to YNAB
A backfilled fill-up SHALL store the source transaction's id as its YNAB transaction id and have YNAB status `synced`, so push sync never sends it to YNAB again. A pending import of the same transaction SHALL be marked `approved` in the same save, so approving it later can't add a second fill-up.

#### Scenario: Sync after backfill
- **WHEN** a client calls `POST /api/fill-ups/{id}/ynab-sync` for a backfilled fill-up
- **THEN** no YNAB transaction is created, and the fill-up stays linked to the transaction it came from with status `synced`

#### Scenario: Pending import of the same transaction
- **WHEN** a pull left a pending import for a transaction and the backfill then imports that transaction
- **THEN** the import's status is `approved`, and a later approve-all adds no second fill-up
