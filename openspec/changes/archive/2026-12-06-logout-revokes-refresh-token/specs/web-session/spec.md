## MODIFIED Requirements

### Requirement: Proactive and single-flight refresh
Before each API call, the app SHALL refresh the tokens when the access token expires within 60 seconds. Concurrent refreshes SHALL share one request to `POST /api/auth/refresh`. A successful refresh SHALL store both new tokens, unless the stored refresh token changed or was cleared while the request was in flight; then it SHALL store nothing and report failure.

#### Scenario: Several calls near expiry
- **WHEN** 3 API calls start while the access token has 30 seconds left
- **THEN** one refresh request is sent and all 3 calls use the new token

#### Scenario: Session cleared during a refresh
- **WHEN** a refresh is in flight and the person signs out before it answers
- **THEN** the tokens it returns are not stored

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
