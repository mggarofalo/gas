# ynab-connection Specification

## Purpose

Covers a household's connection to YNAB: storing the personal access token, choosing the plan, default account and default category, turning sync on or off, and the read-only YNAB lookups (plans, accounts, categories and their cached copies) the web app uses to pick them. Sending fill-ups is covered by `ynab-push-sync`; pulling transactions by `ynab-import-review`.

## Requirements

### Requirement: One connection per household
Each household SHALL have at most one YNAB settings row, holding the encrypted token, plan id and name, account id and name, category id and name, an enabled flag (default false), and the last server knowledge used for delta pulls.

#### Scenario: Two households
- **WHEN** households A and B each save a token
- **THEN** each has its own settings row and neither can read the other's

### Requirement: Token stored encrypted
`PUT /api/settings/ynab/token` SHALL accept `{ apiToken }`, encrypt it with ASP.NET Core Data Protection (purpose `YnabApiToken`), create the household's settings row if needed or replace the stored token, and return 200 with `{ configured: true }`. A blank token SHALL be refused with 400 and an `apiToken` entry "API token is required". Data Protection keys SHALL be kept in `DataProtection:KeysPath` (default `/dp-keys`).

#### Scenario: First token
- **WHEN** a household with no settings saves a token
- **THEN** a settings row is created with sync disabled and the response is `{ configured: true }`

#### Scenario: Replace token
- **WHEN** a household with settings saves a new token
- **THEN** only the token changes; the plan, account, category, enabled flag and server knowledge stay

### Requirement: Reading the connection
`GET /api/settings/ynab` SHALL return `{ configured: false }` when the household has no settings. Otherwise it SHALL return `{ configured: true, maskedToken, planId, planName, accountId, accountName, categoryId, categoryName, enabled }`. The plain token SHALL never be returned.

#### Scenario: No connection
- **WHEN** a household that never saved a token reads its settings
- **THEN** the response is 200 with `{ configured: false }`

### Requirement: Masked token
`maskedToken` SHALL be `****` followed by the token's last 4 characters, or `****` alone for a token of 4 characters or fewer. When the token cannot be decrypted, `maskedToken` SHALL be "(decrypt failed — re-enter token)".

#### Scenario: Masked token
- **WHEN** the stored token ends in `a1b2`
- **THEN** `maskedToken` is `****a1b2`

#### Scenario: Lost Data Protection keys
- **WHEN** the keys that encrypted the token are gone
- **THEN** `configured` is true and `maskedToken` is "(decrypt failed — re-enter token)"

### Requirement: Saving sync settings
`PUT /api/settings/ynab` SHALL accept `{ planId, planName, accountId, accountName, categoryId, categoryName, enabled }`, replace all seven stored values (null clears a value), leave the token untouched, and return 200 with `{ configured: true, enabled }`. Without a settings row it SHALL return 400 with `{ error: "Set a token first via PUT /api/settings/ynab/token" }`. Changing the plan SHALL NOT reset the stored server knowledge or the caches.

#### Scenario: Save before a token
- **WHEN** a household with no settings calls `PUT /api/settings/ynab`
- **THEN** the response is 400 with that error

#### Scenario: Turn sync on
- **WHEN** a household sends a plan, an account and `enabled: true`
- **THEN** the response is `{ configured: true, enabled: true }`

### Requirement: Removing the connection
`DELETE /api/settings/ynab` SHALL delete the household's settings row, if any, and return 204. It SHALL NOT delete cached accounts, cached categories, imports or memo mappings.

#### Scenario: Delete twice
- **WHEN** a household deletes its settings and then deletes again
- **THEN** both calls return 204

### Requirement: Live YNAB lookups
With the household's decrypted token, the API SHALL pass through:
- `GET /api/ynab/plans` as a list of `{ id, name, lastModifiedOn }`;
- `GET /api/ynab/plans/{planId}/accounts` as `{ id, name, type, balance }` for accounts that are on budget, open and not deleted, with `balance` in milliunits;
- `GET /api/ynab/plans/{planId}/categories` as `{ id, name, categoryGroupName }` for categories, in groups, that are not hidden or deleted.

#### Scenario: Closed account hidden
- **WHEN** a plan has an open checking account and a closed credit card
- **THEN** only the checking account is returned

### Requirement: Live lookup errors
Each live lookup SHALL return 400 with `{ error: "YNAB is not configured" }` when the household has no settings or the token cannot be decrypted. A YNAB error SHALL return 400 with `{ error }` holding the message: "YNAB API token is invalid or revoked" for a YNAB 401, and "YNAB API rate limit exceeded (200 requests/hour)" for a YNAB 429.

#### Scenario: Revoked token
- **WHEN** YNAB answers 401
- **THEN** the response is 400 with `{ error: "YNAB API token is invalid or revoked" }`

### Requirement: Reading cached accounts and categories
`GET /api/ynab/accounts/cached` SHALL return the household's cached accounts as `{ accountId, name, type, balance, fetchedAt }`, ordered by name. `GET /api/ynab/categories/cached` SHALL return cached categories as `{ categoryId, name, categoryGroupName, fetchedAt }`, ordered by group name and then name. A non-empty cache SHALL be returned without calling YNAB, however old it is.

#### Scenario: Stale cache is served
- **WHEN** the cache holds accounts fetched last month
- **THEN** `GET /api/ynab/accounts/cached` returns them without calling YNAB

### Requirement: Filling an empty cache
When the cache is empty, each cached read SHALL fetch from YNAB for the saved plan, replace the cache and return it. When there is no saved plan, or the token cannot be decrypted, it SHALL return an empty array. A YNAB error while filling SHALL return 400 with `{ error }`.

#### Scenario: Cache filled on first read
- **WHEN** the account cache is empty and a plan is saved
- **THEN** `GET /api/ynab/accounts/cached` fetches the plan's accounts, stores them, and returns them

#### Scenario: No plan yet
- **WHEN** the category cache is empty and no plan is saved
- **THEN** `GET /api/ynab/categories/cached` returns an empty array

### Requirement: Refreshing the cache
`POST /api/ynab/accounts/refresh` and `POST /api/ynab/categories/refresh` SHALL always fetch from YNAB for the saved plan, replace the household's cache with one `fetchedAt` time, and return it. Without a saved plan they SHALL return 400 with `{ error: "YNAB is not configured" }`; when the token cannot be decrypted, 400 with `{ error: "Failed to decrypt YNAB token" }`.

#### Scenario: Refresh without a plan
- **WHEN** a household with a token but no plan calls `POST /api/ynab/categories/refresh`
- **THEN** the response is 400 with `{ error: "YNAB is not configured" }`

### Requirement: YNAB client settings
The API SHALL call YNAB at `https://api.ynab.com` with the token as a bearer token and a 60-second timeout per request.

#### Scenario: Slow YNAB
- **WHEN** YNAB does not answer within 60 seconds
- **THEN** the request to YNAB is cancelled, and a lookup endpoint waiting on it fails with 500, because a timeout is not turned into a 400
