## MODIFIED Requirements

### Requirement: Fill-up detail
`/fill-ups/{id}` SHALL show the fill-up's fields, trip miles and MPG to 1 decimal place, cost per mile to 3, the Paperless and YNAB statuses as badges, the Paperless error and synced time, the YNAB error, and the YNAB account and category names. Status badges SHALL be green for `synced`, yellow for `pending`, red for `failed` and grey otherwise. "View Receipt" SHALL download the receipt with the session's token and open it in a new tab. The page SHALL NOT offer delete or Paperless resync.

#### Scenario: View a receipt
- **WHEN** a person clicks "View Receipt"
- **THEN** a new tab opens the receipt from a blob URL, which is released after 60 seconds

#### Scenario: Failed YNAB send
- **WHEN** a person opens a fill-up whose YNAB status is `failed` with error "YNAB API token is invalid or revoked"
- **THEN** the page shows a red `failed` badge and the error text

## ADDED Requirements

### Requirement: YNAB retry from the fill-up detail
When a fill-up's YNAB status is `failed`, the detail page SHALL offer "Retry YNAB Sync"; when it is `pending`, "Check YNAB Again". Neither SHALL be offered for `synced` or `none`. Choosing it SHALL call `POST /api/fill-ups/{id}/ynab-sync` once, with the button disabled until the call ends, then reload the fill-up and the fill-up list.

#### Scenario: Pending send
- **WHEN** a person opens a `pending` fill-up
- **THEN** the page offers "Check YNAB Again", not "Retry YNAB Sync"

#### Scenario: Synced fill-up
- **WHEN** a person opens a `synced` fill-up
- **THEN** no YNAB retry is offered

### Requirement: YNAB retry outcome
After a retry, the detail page SHALL show "Sent to YNAB" as a success when the returned status is `synced`, and "YNAB sync is not configured" when it is `none`. Otherwise it SHALL show the returned `ynabSyncError`, or "YNAB sync is {status}" when there is none, as an error. A failed call SHALL show its error message.

#### Scenario: Retry succeeds
- **WHEN** a person clicks "Retry YNAB Sync" on a `failed` fill-up and the endpoint returns `synced`
- **THEN** "Sent to YNAB" appears and the page shows the `synced` badge

#### Scenario: Retry fails again
- **WHEN** the endpoint returns `failed` with error "YNAB API token is invalid or revoked"
- **THEN** that error appears as an error message and the retry stays available

### Requirement: YNAB status flag in the fill-up list
Each fill-up whose YNAB status is `failed` or `pending` SHALL show a small flag, "YNAB failed" or "YNAB pending", in a YNAB column of the table and on its card, with the YNAB error as its tooltip. Other statuses SHALL show no flag.

#### Scenario: Failed send flagged
- **WHEN** the list holds one `failed` fill-up and one `synced` fill-up
- **THEN** only the `failed` one shows "YNAB failed", with its error as the tooltip
