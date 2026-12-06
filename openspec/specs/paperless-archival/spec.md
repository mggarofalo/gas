# paperless-archival Specification

## Purpose

Covers archiving fill-up receipts in Paperless-ngx: the background service that uploads pending receipts, its retry and backoff rules, the document it creates, how it is turned on, and the endpoint that queues a receipt again.

## Requirements

### Requirement: Turning Paperless sync on
The sync service SHALL run only when `Paperless:Enabled` is true and `Paperless:Token` is not blank. Otherwise it SHALL log that sync is disabled and stop, and receipts SHALL stay `pending` indefinitely. The client SHALL call `Paperless:BaseUrl` (default `http://localhost:8000`) with the header `Authorization: Token {token}` and a 30-second timeout.

#### Scenario: Disabled by default
- **WHEN** the app runs with `Paperless__Enabled=false` and a fill-up gets a receipt
- **THEN** the fill-up's `paperlessSyncStatus` is `pending` and stays `pending`

### Requirement: Polling for pending receipts
While running, the service SHALL check every `Paperless:PollIntervalSeconds` seconds (default 30) for fill-ups in every household with Paperless status `pending`, fewer than 3 attempts and a receipt. A failure of one check SHALL be logged and SHALL NOT stop the service.

#### Scenario: One check fails
- **WHEN** one check throws because the database is briefly unavailable
- **THEN** the error is logged and the next check runs after the poll interval

### Requirement: Backoff between attempts
A pending fill-up SHALL be skipped in a check until `2^attempts × 30` seconds have passed since it was last updated, where `attempts` is its failed attempt count. So the first try waits at least 30 seconds after the receipt was saved, the second 60 seconds after the first failure, and the third 120 seconds after the second.

#### Scenario: Receipt just saved
- **WHEN** a receipt was saved 10 seconds ago with 0 attempts
- **THEN** the check skips it

#### Scenario: After one failure
- **WHEN** a fill-up failed once 45 seconds ago
- **THEN** the check skips it until 60 seconds have passed

### Requirement: Paperless document contents
For each due fill-up the service SHALL download the receipt from storage and upload it to Paperless `api/documents/post_document/` with:
- the object's file name;
- title `Gas Receipt — {station name} — {yyyy-MM-dd}`;
- created date equal to the fill-up date;
- tags `gas-receipt`, the vehicle label, and the station name.

Each tag SHALL be looked up by exact name, ignoring case, and created when missing.

#### Scenario: Tags
- **WHEN** a receipt from "Costco" for "2019 Honda Civic" on 30 November 2026 is archived
- **THEN** the document is titled "Gas Receipt — Costco — 2026-11-30" and tagged `gas-receipt`, `2019 Honda Civic` and `Costco`

### Requirement: Outcome of an attempt
On success the fill-up SHALL get status `synced`, the synced time, no error, and the Paperless document id when Paperless returns one (null when it returns no id). On failure the attempt count SHALL increase by one and the error, cut to 500 characters, SHALL be stored; after the third failure the status SHALL become `failed` and no further attempts SHALL be made.

#### Scenario: Three failures
- **WHEN** Paperless rejects the same upload 3 times
- **THEN** the fill-up is `failed` with 3 attempts and the last error

#### Scenario: Older Paperless returns plain text
- **WHEN** Paperless answers the upload with the text `OK`
- **THEN** the fill-up is `synced` with no document id

### Requirement: Queueing a receipt again
`POST /api/fill-ups/{id}/resync` SHALL set the fill-up's Paperless status to `pending`, its attempts to 0 and its error to null, and return 204, whatever its current status. It SHALL return 400 with `{ error: "No receipt attached" }` when the fill-up has no receipt, and 404 when it does not exist. A new or replaced receipt SHALL reset the status the same way.

#### Scenario: Retry a failed receipt
- **WHEN** a client resyncs a `failed` fill-up
- **THEN** the response is 204 and the next due check tries the upload again

#### Scenario: Resync a synced receipt
- **WHEN** a client resyncs a `synced` fill-up
- **THEN** it becomes `pending` and the receipt is uploaded to Paperless again as a new document
