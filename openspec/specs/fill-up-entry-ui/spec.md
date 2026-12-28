# fill-up-entry-ui Specification

## Purpose

Covers the web app's forms for recording and editing a fill-up (`/fill-ups/new` and `/fill-ups/{id}/edit`): the fields and their checks, the number-pad masks, the calculated gallons, station suggestions, the GPS button and its remembered position, the YNAB account and category pickers, and the background receipt upload.

## Requirements

### Requirement: New fill-up fields
The new fill-up form SHALL have vehicle (active vehicles only), date (default today in the browser's time zone), odometer, octane, price per gallon, total price, station name, station address, GPS location, receipt (`image/*` or `.pdf`) and notes. It SHALL require vehicle, date, a positive odometer, price per gallon, total price and station name, showing the message under the field otherwise.

#### Scenario: Missing station
- **WHEN** a person submits without a station name
- **THEN** "Station name is required" shows under the field and nothing is sent

### Requirement: Gallons are calculated on the new form
The new form SHALL NOT ask for gallons. It SHALL show "Gallons" as total price ÷ price per gallon rounded to 3 decimal places, or "--" when either is missing or zero, and SHALL send that value with the total price as `totalCost`.

#### Scenario: Calculated gallons
- **WHEN** a person enters price per gallon 3.299 and total price 34.64
- **THEN** Gallons shows 10.500 and the request sends `gallons` 10.5 and `totalCost` 34.64

### Requirement: Number-pad masks
Odometer, price per gallon, total price, and (on the edit form) gallons SHALL use a text input with `inputMode="numeric"` that takes digits only and fills from the right: 0 decimals for odometer, 3 for prices and gallons, and 2 for total price. The shown value SHALL group thousands with commas. At most 12 digits SHALL be kept, leading zeros SHALL be dropped, and an all-zero entry SHALL read as empty. The caret SHALL stay at the end.

#### Scenario: Typing a price
- **WHEN** a person types 3, 4, 5, 9 into price per gallon
- **THEN** the field reads 0.003, 0.034, 0.345, then 3.459

#### Scenario: Odometer grouping
- **WHEN** a person types 45210 into the odometer
- **THEN** the field reads 45,210

### Requirement: Octane follows the vehicle
On the new form, choosing a vehicle that has a preferred octane SHALL set the octane field to it. The person MAY change it. The form SHALL NOT limit octane to 87, 89, 91 or 93; the API rejects other values.

#### Scenario: Vehicle with premium fuel
- **WHEN** a person picks a vehicle whose octane rating is 91
- **THEN** the octane field shows 91

### Requirement: Station suggestions
Typing 2 or more characters in station name SHALL show up to 5 matching past stations under "Recent", each with its visit count. On the new form, once GPS coordinates are set, the list SHALL also show stations within 0.5 miles under "Nearby" with their distance to 0.1 miles. Choosing a recent station SHALL fill the name. Choosing a nearby station SHALL fill the name and, when it has one, the address. The edit form SHALL show only "Recent".

#### Scenario: Nearby station
- **WHEN** GPS is set and a past station "Costco" at "123 Main St" is 0.2 miles away
- **THEN** focusing station name lists "Costco 0.2 mi" under Nearby, and choosing it fills both name and address

### Requirement: GPS position
"Use Current Location" SHALL fill latitude and longitude and show them to 5 decimal places. It SHALL reuse a position stored in `localStorage` (`gas_last_position`) when that position is under 5 minutes old, without asking the browser, and then show "Remembered — refresh", which asks the browser for a new high-accuracy fix. A fix from the browser SHALL be stored with its time. The browser request SHALL time out after 10 seconds. A failure SHALL show a toast "GPS error: {message}".

#### Scenario: Second fill-up within five minutes
- **WHEN** a person got a fix 2 minutes ago and taps "Use Current Location" again
- **THEN** the stored position is used without a permission prompt, and "Remembered — refresh" appears

#### Scenario: Old fix
- **WHEN** the stored position is 6 minutes old
- **THEN** the browser is asked for a new position

### Requirement: YNAB pickers on the new form
When YNAB is configured, the new form SHALL show "YNAB Account" and "YNAB Category" selects filled from the cached accounts and categories, with a "None" option. Once both lists load, they SHALL default to the saved default account and category. The form SHALL send the chosen account's and category's ids and names.

#### Scenario: Override the account
- **WHEN** a person picks a different account than the default
- **THEN** the request sends that account's `ynabAccountId` and `ynabAccountName`

#### Scenario: YNAB not configured
- **WHEN** the household has no YNAB settings
- **THEN** neither select is shown

### Requirement: Saving a new fill-up
On submit the new form SHALL post the fields and the form's id (see "New fill-up form id") as `multipart/form-data` without the receipt. On success it SHALL refresh the fill-up and stats data, show "Fill-up created" (or "Fill-up saved — uploading receipt in background" when a receipt was chosen), report the YNAB outcome, start the receipt upload, and go to `/fill-ups`. On failure it SHALL show the error inline, as `web-async-feedback` defines for a failed form save, and stay on the form.

#### Scenario: Save with a receipt
- **WHEN** a person saves a fill-up with a receipt photo attached
- **THEN** the fill-up is created first, the person lands on `/fill-ups`, and the receipt uploads afterwards

#### Scenario: Save fails
- **WHEN** the API answers 400 with `{ "error": "Vehicle not found" }`
- **THEN** "Vehicle not found" appears as an alert above "Save Fill-Up" and the page stays on the form

### Requirement: Background receipt upload
After a fill-up is saved, a chosen receipt SHALL be uploaded with `PUT /api/fill-ups/{id}/receipt`, outside the page's lifecycle so it survives navigation. While any upload is in flight, leaving or reloading the site SHALL trigger the browser's "leave site?" prompt. Success SHALL show "Receipt uploaded". Final failure SHALL show, until dismissed, "Receipt upload failed: {message}. You can re-attach it from the fill-up's edit page."

#### Scenario: Navigate during upload
- **WHEN** a person saves a fill-up with a receipt and opens the dashboard at once
- **THEN** the upload carries on and "Receipt uploaded" appears when it finishes

### Requirement: Receipt upload retries
Network errors and 408, 429 and 5xx responses SHALL be retried up to 4 times, after 2, 5, 15 and 30 seconds. Other errors SHALL NOT be retried.

#### Scenario: Flaky connection
- **WHEN** the first two upload attempts fail with network errors and the third succeeds
- **THEN** the receipt is stored and "Receipt uploaded" appears

#### Scenario: File too large
- **WHEN** the API answers 400 because the file is over 10 MB
- **THEN** the upload is not retried and the failure toast appears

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

### Requirement: New fill-up form id
The new form SHALL choose a random UUID when it opens and send it as `id` with every submit of that form, so that the API recognises a repeated Save. A form opened later SHALL use another id. The UUID SHALL also be produced when the page is served over plain HTTP, where `crypto.randomUUID` is unavailable.

#### Scenario: Save pressed again after a failed attempt
- **WHEN** a Save fails because the response never arrived, and the person presses Save again on the same form
- **THEN** both requests carry the same `id`

#### Scenario: Plain HTTP
- **WHEN** the form is opened at an `http://` LAN address
- **THEN** it still sends a version 4 UUID as `id`

### Requirement: YNAB outcome of a new fill-up
After a new fill-up is saved, the form SHALL read `ynabSyncStatus` and `ynabSyncError` from the response and report the outcome in a second toast: "Sent to YNAB" as a success for `synced`; "YNAB sync failed: {error}. Retry from the fill-up's page." as an error for `failed`; "YNAB hasn't confirmed this fill-up yet. Check again from the fill-up's page." as information for `pending`. It SHALL show no second toast for `none`.

#### Scenario: YNAB push succeeded
- **WHEN** the create response has `ynabSyncStatus: "synced"`
- **THEN** "Fill-up created" and "Sent to YNAB" both appear

#### Scenario: YNAB push failed
- **WHEN** the create response has `ynabSyncStatus: "failed"` and `ynabSyncError: "YNAB API token is invalid or revoked"`
- **THEN** "Fill-up created" appears, and an error toast reads "YNAB sync failed: YNAB API token is invalid or revoked. Retry from the fill-up's page."

#### Scenario: YNAB not configured
- **WHEN** the create response has `ynabSyncStatus: "none"`
- **THEN** only "Fill-up created" appears
