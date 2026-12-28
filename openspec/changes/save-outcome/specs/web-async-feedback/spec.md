## ADDED Requirements

### Requirement: Failed form save
A failed form save SHALL show its error inline in the form as a `role="alert"` message that takes keyboard focus and stays until the next submit. It SHALL NOT use a toast, and the form SHALL keep the values entered. The message SHALL sit above the submit button, except on the sign-in and change-password pages, where it sits above the form. The text SHALL be the API's error message, or the form's own fallback when there is none.

#### Scenario: Validation rejected by the API
- **WHEN** a person saves an edited fill-up and the API answers 400 with `{ "error": "Odometer must be greater than the previous fill-up" }`
- **THEN** that text appears as an alert above "Save Changes" with focus on it, no toast appears, and the form still holds the entered values

#### Scenario: Next submit
- **WHEN** the person presses save again
- **THEN** the alert disappears while the new save runs

#### Scenario: Reopened form
- **WHEN** a vehicle edit fails, the person cancels it and opens the edit form of another vehicle
- **THEN** that form shows no error

### Requirement: Save while offline
A save or row action started while the browser reports it is offline SHALL be sent anyway, and SHALL fail at once with "Couldn't reach the server" when the request cannot be made. It SHALL NOT wait for the connection to return.

#### Scenario: Save in a dead zone
- **WHEN** a person presses "Save Fill-Up" with no connection
- **THEN** the button stops showing "Saving..." and "Couldn't reach the server" appears as the form's alert
