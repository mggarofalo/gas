## ADDED Requirements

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
