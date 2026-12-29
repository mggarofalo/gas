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

### Requirement: First load
While a page's data is loading for the first time, the page SHALL show nothing for 200 ms and then a spinner with a screen-reader label. It SHALL NOT show the empty state before the data has arrived.

#### Scenario: Fast load
- **WHEN** the data arrives within 200 ms
- **THEN** no spinner is shown

#### Scenario: Slow load
- **WHEN** the data has not arrived after 200 ms
- **THEN** a spinner labelled "Loading" is shown until it does

### Requirement: Failed load
When a page's data fails to load and none is cached, the page SHALL show an error panel with `role="alert"`, the error's message and a "Try again" button that loads it again. It SHALL NOT show the empty state or a "not found" message for the failure. When the fill-up detail or edit page gets a 404, it SHALL show "Fill-up not found." in the panel, without the button. When the new or edit fill-up form cannot load the vehicle list, it SHALL show the panel in place of the form.

#### Scenario: Server error on the fill-up list
- **WHEN** `GET /api/fill-ups` answers 500 with `{ "error": "Database is unavailable" }`
- **THEN** the list shows an alert with "Database is unavailable" and "Try again", and not "No fill-ups found"

#### Scenario: Try again
- **WHEN** a person presses "Try again" and the request now succeeds
- **THEN** the panel is replaced by the data

#### Scenario: Missing fill-up
- **WHEN** `GET /api/fill-ups/{id}` answers 404
- **THEN** the page shows "Fill-up not found." and no "Try again"

#### Scenario: Server error on the fill-up detail
- **WHEN** `GET /api/fill-ups/{id}` answers 500
- **THEN** the page shows the error panel with "Try again", and not "Fill-up not found."

### Requirement: Load retries
A failed load SHALL be retried once when it failed with a network error or a 408, 429 or 5xx response. Any other response, and a read that timed out, SHALL NOT be retried.

#### Scenario: Not found
- **WHEN** `GET /api/fill-ups/{id}` answers 404
- **THEN** the request is made once

#### Scenario: Server hiccup
- **WHEN** the first request answers 503 and the second succeeds
- **THEN** the page shows the data and no error

### Requirement: Failed refresh
When data already on screen fails to refresh in the background, the page SHALL keep showing it and SHALL NOT show an error.

#### Scenario: Refresh fails
- **WHEN** the fill-up list is on screen and its background refresh answers 500
- **THEN** the list stays as it was

### Requirement: Offline load
When a page is opened while the browser is offline and its data is not cached, the page SHALL show a panel reading "You're offline" in place of the spinner, and SHALL load the data by itself when the connection returns.

#### Scenario: Open the list offline
- **WHEN** a person opens `/fill-ups` with no connection and nothing cached
- **THEN** "You're offline" is shown, and the list appears once the connection is back

### Requirement: Read timeout
A JSON read (`GET`) that has not been answered within 20 seconds SHALL be aborted and SHALL fail with "The server took too long to respond". Saves, deletes, receipt uploads and receipt downloads SHALL have no timeout.

#### Scenario: Stalled read
- **WHEN** `GET /api/fill-ups` has not answered after 20 seconds
- **THEN** the request is aborted and the list shows the error panel with "The server took too long to respond"

#### Scenario: Slow save
- **WHEN** `POST /api/fill-ups` takes 45 seconds because YNAB is slow
- **THEN** the request is not aborted

### Requirement: Paging and filtering
While the fill-up list or the YNAB imports list is loading another page or a changed filter, the rows already on screen SHALL stay, dimmed, in a region marked `aria-busy="true"`, until the new rows replace them. The spinner SHALL NOT replace them. The page indicator SHALL be a polite live region whose text reads "Page {n} of {total}" to a screen reader. If the new load fails, the error panel SHALL replace the rows.

#### Scenario: Next page
- **WHEN** a person presses "Next" on the fill-up list and page 2 has not arrived yet
- **THEN** page 1's rows are still shown, dimmed, in a region with `aria-busy="true"`, and the indicator reads "Page 2 of 3"

#### Scenario: Page arrives
- **WHEN** page 2 arrives
- **THEN** its rows replace page 1's, at full strength, and the region is no longer busy

#### Scenario: Filter change
- **WHEN** a person picks a vehicle in the fill-up list's filter
- **THEN** the unfiltered rows stay, dimmed, until the filtered rows arrive

### Requirement: Toast live regions
Toasts SHALL be shown inside two live regions that are on the page from the start: a `role="status"` region for success and information toasts and a `role="alert"` region for error toasts. Every toast SHALL have a "Dismiss notification" button.

#### Scenario: Success toast
- **WHEN** a save succeeds
- **THEN** its toast appears inside the `role="status"` region, which was already on the page

#### Scenario: Error toast
- **WHEN** a row action fails
- **THEN** its toast appears inside the `role="alert"` region

#### Scenario: Dismiss
- **WHEN** a person presses "Dismiss notification" on a toast
- **THEN** the toast is removed and its region stays on the page, empty

### Requirement: Toast lifetime
A success or information toast SHALL leave by itself after 4 seconds unless the caller gives another time. An error toast SHALL stay until the person dismisses it.

#### Scenario: Success leaves
- **WHEN** a success toast has been shown for 4 seconds
- **THEN** it is removed

#### Scenario: Error stays
- **WHEN** an error toast has been shown for a minute
- **THEN** it is still there

### Requirement: Toast position
Below the `sm` breakpoint the toasts SHALL appear at the top of the screen under the header, so they do not cover a form's buttons; from `sm` up, at the bottom right. Both positions SHALL add the safe-area inset.

#### Scenario: Saving on a phone
- **WHEN** a person on a phone saves a fill-up and a toast appears
- **THEN** the toast is at the top of the screen and the Save button is not covered
