# web-session Specification

## Purpose

Covers how the web app (`src/frontend`) keeps a person signed in: where tokens are kept, restoring a session on load, refreshing tokens, handling 401 responses, guarding routes, the sign-in and change-password pages, and signing out. The API side of sign-in is covered by `authentication`.

## Requirements

### Requirement: Token storage
The web app SHALL keep the access token in `localStorage` under `gas_access_token` and the refresh token under `gas_refresh_token`. Clearing the session SHALL remove both and also the remembered GPS position (`gas_last_position`).

#### Scenario: Sign-out clears the GPS fix
- **WHEN** a person signs out after using "Use Current Location"
- **THEN** both tokens and the remembered position are removed from `localStorage`

### Requirement: Restoring the session on load
Before the router mounts, the app SHALL check the stored access token. When there is none, or it has not expired by its `exp` claim, the router SHALL mount at once. When it has expired, the app SHALL show a centred spinner labelled "Restoring your session", try one refresh, clear the session if the refresh fails, and then mount the router.

#### Scenario: Expired token with a good refresh token
- **WHEN** the page loads with an expired access token and a valid refresh token
- **THEN** a spinner shows, the tokens are refreshed, and the requested page opens without a trip to `/login`

#### Scenario: Refresh fails on load
- **WHEN** the page loads with an expired access token and the refresh is refused
- **THEN** the tokens are cleared and the router sends the person to `/login`

### Requirement: Proactive and single-flight refresh
Before each API call, the app SHALL refresh the tokens when the access token expires within 60 seconds. Concurrent refreshes SHALL share one request to `POST /api/auth/refresh`. A successful refresh SHALL store both new tokens, unless the stored refresh token changed or was cleared while the request was in flight; then it SHALL store nothing and report failure.

#### Scenario: Several calls near expiry
- **WHEN** 3 API calls start while the access token has 30 seconds left
- **THEN** one refresh request is sent and all 3 calls use the new token

#### Scenario: Session cleared during a refresh
- **WHEN** a refresh is in flight and the person signs out before it answers
- **THEN** the tokens it returns are not stored

### Requirement: Handling 401 responses
When an API call returns 401, the app SHALL refresh once and repeat the call with the new token. If the repeated call, or the refresh, still yields 401, the app SHALL clear the session and send the browser to `/login`.

#### Scenario: Revoked refresh token
- **WHEN** an API call returns 401 and the refresh is refused
- **THEN** the session is cleared and the browser loads `/login`

### Requirement: API error messages
For a non-success response other than 401, the app SHALL raise an error whose message is the JSON body's `message`, else its `error`, else the raw body text. Pages SHALL show that message in a toast or inline error.

#### Scenario: Validation problem document
- **WHEN** the API answers 400 with a validation problem document, which has neither `message` nor `error`
- **THEN** the error message is the raw JSON text of the response

### Requirement: Route guards
Every page except `/login` and `/change-password` SHALL require a stored access token, or else redirect to `/login`. Those pages SHALL also redirect to `/change-password` when the access token's `must_reset_password` claim is set, meaning the string `"true"` (how the API writes it) or the JSON boolean `true`. `/change-password` SHALL require a stored access token.

#### Scenario: Not signed in
- **WHEN** a person with no stored token opens `/fill-ups`
- **THEN** they are redirected to `/login`

#### Scenario: Claim as the API writes it
- **WHEN** the access token carries `must_reset_password` as the string `"true"`, which is how the API writes it
- **THEN** opening `/fill-ups` redirects to `/change-password`

#### Scenario: Reset not required
- **WHEN** the access token carries `must_reset_password` as the string `"false"`
- **THEN** the guard does not redirect to `/change-password`

### Requirement: Sign-in page
`/login` SHALL ask for an email (which must look like an email) and a password (required). On success it SHALL store the tokens and go to `/change-password` when the sign-in response's `mustResetPassword` is `true` or the stored token's claim requires a reset, or `/` otherwise. On failure it SHALL show the API's error message above the form. The button SHALL read "Sign in", and "Signing in..." while waiting.

#### Scenario: Wrong password
- **WHEN** a person signs in with a wrong password
- **THEN** the page stays on `/login` and shows the raw JSON of the API's problem document, because it has no `message` or `error` field

#### Scenario: First sign-in of the bootstrapped owner
- **WHEN** the owner signs in with the seeded password and the response has `mustResetPassword: true`
- **THEN** the page goes to `/change-password`, not `/`

### Requirement: Change-password page
`/change-password` SHALL ask for the current password, a new password of at least 8 characters, and a confirmation that matches it ("Passwords do not match" otherwise). On success it SHALL show the toast "Password changed successfully. Please log in again.", clear the session and go to `/login`. The API's 12-character policy SHALL still apply, and its rejection SHALL be shown above the form.

#### Scenario: Ten-character password
- **WHEN** a person enters a 10-character new password
- **THEN** the form submits, and the page shows the API's validation problem document as raw JSON

### Requirement: Signing out
The sidebar's "Logout" button SHALL call `POST /api/auth/logout` with the current access token, refreshing it first like any other API call, so the server revokes the stored refresh token. The call SHALL be best effort: whether it succeeds, fails or takes longer than 5 seconds in all (any refresh included), the app SHALL then clear the session in the browser and load `/login`.

#### Scenario: Logout
- **WHEN** a person clicks "Logout"
- **THEN** `POST /api/auth/logout` is sent with their access token, the session is cleared, and the browser loads `/login`

#### Scenario: Old refresh token after logout
- **WHEN** a person clicks "Logout" and the refresh token they held is then sent to `POST /api/auth/refresh`
- **THEN** the refresh returns 401

#### Scenario: Logout while the API is unreachable
- **WHEN** a person clicks "Logout" and the logout request fails
- **THEN** the session is still cleared and the browser loads `/login`

#### Scenario: Refresh hangs during logout
- **WHEN** a person with an expired access token clicks "Logout" and the refresh request doesn't answer
- **THEN** after 5 seconds the session is cleared and the browser loads `/login`, and a refresh that answers later doesn't store its tokens
