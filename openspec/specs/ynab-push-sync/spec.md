# ynab-push-sync Specification

## Purpose

Covers sending a fill-up to YNAB as a transaction: when a send happens, what the transaction contains, how a fill-up is linked to its transaction, and how retries avoid ever creating a duplicate in the owner's budget. The vocabulary follows "YNAB Bank Matching and Push Retries" in `docs/design/backend.md`.

## Requirements

### Requirement: When a fill-up is sent
The API SHALL try a YNAB send when a fill-up is created through `POST /api/fill-ups`, and when a client calls `POST /api/fill-ups/{id}/ynab-sync`. The sync endpoint SHALL return 200 with `{ ynabSyncStatus, ynabTransactionId, ynabSyncError }` after the attempt, or 404 when the fill-up does not exist. Updating a fill-up, approving an import and running a backfill SHALL NOT send anything.

#### Scenario: Manual retry
- **WHEN** a client calls `POST /api/fill-ups/{id}/ynab-sync` for a fill-up whose last send was rejected
- **THEN** the API tries again and returns the resulting status, transaction id and error

#### Scenario: Edit does not resend
- **WHEN** a client changes the total cost of a synced fill-up
- **THEN** no request is made to YNAB and the YNAB transaction keeps the old amount

### Requirement: Send conditions
A send SHALL do nothing, and leave the status unchanged, when the household has no YNAB settings, sync is disabled, no plan is saved, or neither the fill-up's account override nor the default account is set.

#### Scenario: Sync disabled
- **WHEN** a fill-up is created while the household's YNAB sync is disabled
- **THEN** `ynabSyncStatus` stays `none` and YNAB is not called

### Requirement: Linked fill-ups are never sent again
When a fill-up already has a YNAB transaction id, a send SHALL set its status to `synced`, clear its error, and make no YNAB call. When its status is `synced` without a transaction id (left by older versions), a send SHALL do nothing.

#### Scenario: Approved import
- **WHEN** a client calls the sync endpoint for a fill-up created by approving an import
- **THEN** the status is `synced` and no transaction is created

### Requirement: Look up before sending
Before creating a transaction, the API SHALL fetch every transaction in the saved plan and look for this fill-up's reference: a memo containing `[GAS:{fill-up id as 32 lowercase hex digits}]`, or an `import_id` of `GAS:{same digits}` (the legacy form). One match SHALL link the fill-up to that transaction, set `synced`, clear the error, and send nothing.

#### Scenario: Response was lost
- **WHEN** an earlier send reached YNAB but the app never saved the transaction id, and the client retries
- **THEN** the retry finds the memo reference, links the transaction and sets `synced` without posting again

### Requirement: Duplicate references block the send
When more than one transaction carries the fill-up's reference, the API SHALL send nothing and record the error "Multiple YNAB transactions have this fill-up reference. Resolve the duplicates in YNAB before retrying."

#### Scenario: Duplicates in YNAB
- **WHEN** two YNAB transactions carry the same fill-up reference
- **THEN** nothing is posted and `ynabSyncError` asks the owner to resolve the duplicates

### Requirement: Failed lookup sends nothing
When fetching the plan's transactions fails, the API SHALL post nothing and record the error. The status SHALL become `failed`, unless it was already `pending`, in which case it stays `pending`.

#### Scenario: Lookup fails
- **WHEN** fetching the plan's transactions fails before any create was attempted
- **THEN** nothing is posted, the status becomes `failed` (or stays `pending` if it was `pending`), and the error is recorded

### Requirement: Transaction contents
A new transaction SHALL have:
- the fill-up's account override, or else the default account;
- the fill-up date as `yyyy-MM-dd`;
- amount `-(totalCost × 1000)` in milliunits, as a whole number (an outflow);
- payee name equal to the station name;
- the fill-up's category override, or else the default category (possibly none);
- cleared status `uncleared` and approved `true`;
- no `import_id`, so a later bank import can match it.

#### Scenario: No import id
- **WHEN** a fill-up is sent
- **THEN** the create request has no `import_id` and is `uncleared`

### Requirement: Transaction memo
The memo SHALL be `"{vehicle label}, {octane, or 87 when none}, ${price per gallon to 3 decimal places}, {odometer}, [GAS:{32 hex digits}]"`, formatted with the invariant culture.

#### Scenario: Memo and amount
- **WHEN** a fill-up for "2019 Honda Civic" with no octane, price 3.299, odometer 45210 and total 34.64 is sent
- **THEN** the amount is -34640 and the memo is `2019 Honda Civic, 87, $3.299, 45210, [GAS:<id>]`

### Requirement: Claim before posting
Before posting, the API SHALL save status `pending` with no error. The YNAB sync status SHALL be a concurrency token, so when two requests try to send the same fill-up, only the one whose save succeeds posts. The other SHALL reload the fill-up and leave its state as saved by the winner.

#### Scenario: Two clicks at once
- **WHEN** two sync requests for one fill-up run at the same time
- **THEN** YNAB receives at most one create request

### Requirement: Outcome of a post
When YNAB returns a transaction id, the API SHALL store it and set `synced`. When YNAB answers 409 or returns no id, the status SHALL stay `pending` with the error "YNAB did not return a transaction ID. Retry to look up the fill-up reference." Stored errors SHALL be cut to 500 characters.

#### Scenario: Conflict
- **WHEN** YNAB answers 409 to the create
- **THEN** the status stays `pending` and the next retry only looks up the reference

### Requirement: Rejected versus uncertain posts
When YNAB explicitly rejects the post with 400, 401, 403, 404, 422 or 429, the status SHALL become `failed`, so a later retry may post again. Any other failure after the post started (timeout, network error, 5xx, failure to save the result) SHALL leave the status `pending`.

#### Scenario: Explicit rejection
- **WHEN** YNAB answers 400 to the create
- **THEN** the status is `failed`, and the next retry looks up and then posts again if nothing is found

#### Scenario: Timeout
- **WHEN** the create request times out
- **THEN** the status stays `pending` and the error records the failure

### Requirement: Uncertain sends are never resent
When a send starts with status `pending` and the lookup finds no reference, the API SHALL NOT post. It SHALL keep `pending` and set the error "The previous send to YNAB has an unknown outcome. No matching fill-up reference was found; no new transaction was sent. Check YNAB before retrying." This SHALL hold across process restarts.

#### Scenario: Retry after an unknown outcome
- **WHEN** a fill-up is `pending` after a timeout and the owner retries, and YNAB has no transaction with its reference
- **THEN** nothing is posted and the response's `ynabSyncError` explains that manual reconciliation is needed

### Requirement: GAS transactions are recognised everywhere
A YNAB transaction SHALL count as created by GAS when its `import_id` starts with `GAS:` or its memo contains `[GAS:` followed by 32 lowercase hex digits and `]`. Pull and backfill SHALL skip such transactions.

#### Scenario: Marker in a bank-matched memo
- **WHEN** a bank import matched a GAS transaction and kept its memo with the marker
- **THEN** a pull skips it
