## MODIFIED Requirements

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
