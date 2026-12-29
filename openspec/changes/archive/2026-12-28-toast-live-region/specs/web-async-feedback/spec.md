## ADDED Requirements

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
