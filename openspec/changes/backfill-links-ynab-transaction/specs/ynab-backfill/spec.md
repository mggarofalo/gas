## MODIFIED Requirements

### Requirement: Backfilled fill-up values
For each assigned transaction, total cost SHALL be the absolute amount in dollars, price the parsed price (or 0), odometer the parsed odometer (or 0), octane the parsed octane, and station the payee (or "Unknown"). Gallons SHALL be the parsed gallons, or else total cost ÷ price rounded to 3 decimal places, or 0 when there is no price. The fill-up's YNAB fields are set by "Backfilled fill-ups are linked to YNAB".

#### Scenario: No odometer in the memo
- **WHEN** a memo is `Civic, $3.299`
- **THEN** the fill-up is imported with odometer 0

### Requirement: Backfill de-duplication
A transaction SHALL be skipped, counting in `skipped`, when the household already has a saved fill-up linked to that YNAB transaction id, or one with the same vehicle, date and odometer. Transactions in the same request SHALL NOT be checked against each other.

#### Scenario: Run twice
- **WHEN** the same backfill runs twice with `dryRun` false
- **THEN** the second run imports nothing and counts every transaction it imported before as `skipped`

#### Scenario: Transaction already linked
- **WHEN** a transaction's id is already the YNAB transaction id of a fill-up in the household, with a different odometer
- **THEN** the transaction is counted as `skipped` and no fill-up is added

## ADDED Requirements

### Requirement: Backfilled fill-ups are linked to YNAB
A backfilled fill-up SHALL store the source transaction's id as its YNAB transaction id and have YNAB status `synced`, so push sync never sends it to YNAB again. A pending import of the same transaction SHALL be marked `approved` in the same save, so approving it later can't add a second fill-up.

#### Scenario: Sync after backfill
- **WHEN** a client calls `POST /api/fill-ups/{id}/ynab-sync` for a backfilled fill-up
- **THEN** no YNAB transaction is created, and the fill-up stays linked to the transaction it came from with status `synced`

#### Scenario: Pending import of the same transaction
- **WHEN** a pull left a pending import for a transaction and the backfill then imports that transaction
- **THEN** the import's status is `approved`, and a later approve-all adds no second fill-up
