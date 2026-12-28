## MODIFIED Requirements

### Requirement: Saving a new fill-up
On submit the new form SHALL post the fields and the form's id (see "New fill-up form id") as `multipart/form-data` without the receipt. On success it SHALL refresh the fill-up and stats data, show "Fill-up created" (or "Fill-up saved — uploading receipt in background" when a receipt was chosen), report the YNAB outcome, start the receipt upload, and go to `/fill-ups`. On failure it SHALL show the error inline, as `web-async-feedback` defines for a failed form save, and stay on the form.

#### Scenario: Save with a receipt
- **WHEN** a person saves a fill-up with a receipt photo attached
- **THEN** the fill-up is created first, the person lands on `/fill-ups`, and the receipt uploads afterwards

#### Scenario: Save fails
- **WHEN** the API answers 400 with `{ "error": "Vehicle not found" }`
- **THEN** "Vehicle not found" appears as an alert above "Save Fill-Up" and the page stays on the form

## ADDED Requirements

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
