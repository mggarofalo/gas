# fuel-statistics Specification

## Purpose

Covers the aggregate numbers returned by `GET /api/stats`: totals, averages, miles driven and cost per mile across a household's fill-ups, optionally limited to one vehicle and a date range.

## Requirements

### Requirement: Statistics filters
`GET /api/stats` SHALL accept optional `vehicleId`, `startDate` and `endDate`, and SHALL compute every value from the household's fill-ups that match them. Both dates SHALL be inclusive.

#### Scenario: One vehicle
- **WHEN** a client calls `GET /api/stats?vehicleId={V}`
- **THEN** only vehicle V's fill-ups are counted

### Requirement: Statistics totals
The response SHALL be `{ totalFillUps, totalGallons, totalCost, totalMiles, avgMpg, avgPricePerGallon, avgCostPerFillUp, costPerMile }`. `totalFillUps` SHALL be the number of matching fill-ups, and `totalGallons` and `totalCost` their sums. `totalMiles` SHALL be, for each vehicle, its highest odometer minus its lowest odometer among the matching fill-ups, summed over vehicles.

#### Scenario: Two vehicles
- **WHEN** vehicle A spans 1,000 miles and vehicle B spans 500 miles
- **THEN** `totalMiles` is 1,500

### Requirement: Statistics averages
`avgMpg` SHALL be `totalMiles ÷ totalGallons` rounded to 1 decimal place. `avgPricePerGallon` SHALL be the plain average of each fill-up's price, not weighted by gallons, rounded to 3 decimal places. `avgCostPerFillUp` SHALL be `totalCost ÷ totalFillUps` rounded to 2 places. `costPerMile` SHALL be `totalCost ÷ totalMiles` rounded to 2 places. `avgMpg` and `costPerMile` SHALL be null when `totalMiles` is 0. The per-fill-up plausibility guard SHALL NOT apply.

#### Scenario: Two fill-ups of one vehicle
- **WHEN** a vehicle has fill-ups at 45,000 miles (10 gallons, $3.000/gal, $30.00) and 45,300 miles (10 gallons, $3.500/gal, $35.00)
- **THEN** `totalFillUps` is 2, `totalGallons` 20, `totalCost` 65.00, `totalMiles` 300, `avgMpg` 15.0, `avgPricePerGallon` 3.250, `avgCostPerFillUp` 32.50 and `costPerMile` 0.22

#### Scenario: One fill-up
- **WHEN** only one fill-up matches
- **THEN** `totalMiles` is 0, and `avgMpg` and `costPerMile` are null

### Requirement: Empty statistics
When no fill-up matches, the response SHALL have `totalFillUps`, `totalGallons`, `totalCost` and `totalMiles` of 0 and every average and `costPerMile` null.

#### Scenario: New household
- **WHEN** a household with no fill-ups calls `GET /api/stats`
- **THEN** the response is 200 with zeros and nulls
