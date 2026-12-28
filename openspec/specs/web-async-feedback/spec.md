# web-async-feedback Specification

## Purpose

Covers how the web app shows that an asynchronous operation is running, has succeeded or has failed, the same way on every page: pending buttons, slow saves, row actions, save outcomes, loading and failed loads, paging, and toasts. The pages themselves are in `web-pages` and `fill-up-entry-ui`.

## Requirements

### Requirement: Pending button
While an action started from a button is running, that button SHALL show a spinner and a pending label at full colour, SHALL be marked `aria-disabled="true"` without the `disabled` attribute so it keeps keyboard focus, and SHALL ignore further presses, including a form submit by the Enter key. Form fields SHALL stay editable. This applies to every form save and to every button that starts a request or a location read.

#### Scenario: Saving a fill-up
- **WHEN** a person presses "Save Fill-Up" and the server has not answered yet
- **THEN** the button shows a spinner and "Saving...", is `aria-disabled`, and still has focus

#### Scenario: Second press
- **WHEN** a person presses a pending button again, or presses Enter in a field of its form
- **THEN** no second request is sent

### Requirement: Slow save notice
A form save that is still running after 3 seconds SHALL show "Still saving…" under its button, and after 15 seconds "Taking longer than usual. Keep this page open." instead. Sign in SHALL say "Still signing in…" and change password "Still changing…" for the first message. The line SHALL be a polite status region and SHALL disappear when the save ends.

#### Scenario: YNAB is slow
- **WHEN** a fill-up save has been running for 3 seconds
- **THEN** "Still saving…" appears under the button

#### Scenario: Very slow save
- **WHEN** the save has been running for 15 seconds
- **THEN** the line reads "Taking longer than usual. Keep this page open."

#### Scenario: Save ends
- **WHEN** the save succeeds or fails
- **THEN** the line is empty

### Requirement: Row actions
An action on one row of a list SHALL show the pending button on that row only, and SHALL report its result in a toast. Other rows SHALL stay usable while it runs. While one action on a row is running, the row's other actions SHALL be unavailable. This applies to Approve and Dismiss on the YNAB imports page and to Deactivate and Reactivate on the vehicles page.

#### Scenario: Approve one import
- **WHEN** a person approves one of two pending imports and the server has not answered yet
- **THEN** that row's Approve is pending and its Dismiss is disabled, and the other row's Approve and Dismiss can still be pressed

#### Scenario: Two rows at once
- **WHEN** a person approves one import and then another before the first finishes
- **THEN** both rows show a pending Approve until their own call ends

#### Scenario: Reactivate a vehicle
- **WHEN** a person presses "Reactivate" and the server has not answered yet
- **THEN** that vehicle's button shows a spinner and "Reactivating..."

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
