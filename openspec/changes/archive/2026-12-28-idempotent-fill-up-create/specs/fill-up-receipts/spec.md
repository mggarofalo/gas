## MODIFIED Requirements

### Requirement: Receipt on create
When `POST /api/fill-ups` includes a `receipt` file, the API SHALL check the file before it saves the fill-up. An invalid file SHALL return 400 with a validation problem document keyed `receipt`, and no fill-up SHALL be saved. A valid file SHALL be stored after the fill-up is saved, the fill-up's Paperless status set to `pending`, and the fill-up saved again. A receipt sent with a repeated create (see `fill-up-records`, "Repeated create") SHALL be ignored.

#### Scenario: Valid receipt on create
- **WHEN** a client posts a valid fill-up with a 2 MB JPEG receipt
- **THEN** the response is 201, `receiptUrl` is set and `paperlessSyncStatus` is `pending`

#### Scenario: Invalid receipt on create
- **WHEN** a client posts a valid fill-up with a `text/plain` receipt
- **THEN** the response is 400 with a `receipt` entry, and no fill-up exists for that data
