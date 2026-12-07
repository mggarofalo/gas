## REMOVED Requirements

### Requirement: Edit fill-up form
**Reason**: It recorded an edit form that couldn't change the vehicle and left the total cost stale. Replaced by "Edit fill-up form fields", "Edit fill-up vehicle choices" and "Edit fill-up totals".
**Migration**: None; the page keeps its route and most of its fields.

## ADDED Requirements

### Requirement: Edit fill-up form fields
The edit form SHALL load the fill-up and show vehicle, date, odometer, octane, total price, price per gallon, the calculated gallons, station name, station address, GPS, receipt and notes. On submit it SHALL send `vehicleId, date, odometerMiles, stationName, stationAddress, notes`, and `octaneRating`, `latitude` and `longitude` when set. On success it SHALL show "Fill-up updated" and go to the detail page.

#### Scenario: Change the vehicle
- **WHEN** a person picks a different vehicle on the edit form and saves
- **THEN** the fill-up belongs to the new vehicle

#### Scenario: Existing receipt
- **WHEN** the fill-up already has a receipt
- **THEN** the form says "A receipt is already attached — uploading a new one replaces it."

### Requirement: Edit fill-up vehicle choices
The edit form's vehicle options SHALL be the active vehicles plus the fill-up's own vehicle, even when that vehicle is inactive.

#### Scenario: Deactivated vehicle
- **WHEN** the fill-up's vehicle has been deactivated
- **THEN** the select shows that vehicle, and saving keeps it

### Requirement: Edit fill-up totals
When the total price or price per gallon was changed, the edit form SHALL send `totalCost`, `pricePerGallon` and `gallons` = total ÷ price rounded to 3 decimal places, leaving `gallons` out when the price is 0. Otherwise it SHALL send none of the three, so the stored values are kept.

#### Scenario: Change the price
- **WHEN** a person changes the price per gallon of a $40.00 fill-up to 4.000 and saves
- **THEN** the form sends `totalCost=40`, `pricePerGallon=4` and `gallons=10`

#### Scenario: Totals untouched
- **WHEN** a person changes only the station name and saves
- **THEN** the form sends no `totalCost`, `pricePerGallon` or `gallons`, and the stored values are kept
