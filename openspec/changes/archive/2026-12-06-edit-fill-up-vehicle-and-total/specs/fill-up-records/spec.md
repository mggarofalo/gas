## MODIFIED Requirements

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
