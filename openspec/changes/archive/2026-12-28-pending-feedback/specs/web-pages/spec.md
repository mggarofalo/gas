## MODIFIED Requirements

### Requirement: YNAB retry from the fill-up detail
When a fill-up's YNAB status is `failed`, the detail page SHALL offer "Retry YNAB Sync"; when it is `pending`, "Check YNAB Again". Neither SHALL be offered for `synced` or `none`. Choosing it SHALL call `POST /api/fill-ups/{id}/ynab-sync` once, with the button pending (as `web-async-feedback` defines) until the call ends, then reload the fill-up and the fill-up list.

#### Scenario: Pending send
- **WHEN** a person opens a `pending` fill-up
- **THEN** the page offers "Check YNAB Again", not "Retry YNAB Sync"

#### Scenario: Synced fill-up
- **WHEN** a person opens a `synced` fill-up
- **THEN** no YNAB retry is offered

#### Scenario: Retry in flight
- **WHEN** a person clicks "Retry YNAB Sync" and the endpoint has not answered yet
- **THEN** the button reads "Contacting YNAB…", is `aria-disabled`, and a second click sends nothing
