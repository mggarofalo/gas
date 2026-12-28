## MODIFIED Requirements

### Requirement: Saving a new fill-up
On submit the new form SHALL post the fields and the form's id (see "New fill-up form id") as `multipart/form-data` without the receipt. On success it SHALL refresh the fill-up and stats data, show "Fill-up created" (or "Fill-up saved — uploading receipt in background" when a receipt was chosen), start the receipt upload, and go to `/fill-ups`. On failure it SHALL show the error in a toast and stay on the form.

#### Scenario: Save with a receipt
- **WHEN** a person saves a fill-up with a receipt photo attached
- **THEN** the fill-up is created first, the person lands on `/fill-ups`, and the receipt uploads afterwards

## ADDED Requirements

### Requirement: New fill-up form id
The new form SHALL choose a random UUID when it opens and send it as `id` with every submit of that form, so that the API recognises a repeated Save. A form opened later SHALL use another id. The UUID SHALL also be produced when the page is served over plain HTTP, where `crypto.randomUUID` is unavailable.

#### Scenario: Save pressed again after a failed attempt
- **WHEN** a Save fails because the response never arrived, and the person presses Save again on the same form
- **THEN** both requests carry the same `id`

#### Scenario: Plain HTTP
- **WHEN** the form is opened at an `http://` LAN address
- **THEN** it still sends a version 4 UUID as `id`
