## MODIFIED Requirements

### Requirement: Signing out
The sidebar's "Logout" button SHALL call `POST /api/auth/logout` with the current access token, refreshing it first like any other API call, so the server revokes the stored refresh token. The call SHALL be best effort: whether it succeeds, fails or takes longer than 5 seconds, the app SHALL then clear the session in the browser and load `/login`.

#### Scenario: Logout
- **WHEN** a person clicks "Logout"
- **THEN** `POST /api/auth/logout` is sent with their access token, the session is cleared, and the browser loads `/login`

#### Scenario: Old refresh token after logout
- **WHEN** a person clicks "Logout" and the refresh token they held is then sent to `POST /api/auth/refresh`
- **THEN** the refresh returns 401

#### Scenario: Logout while the API is unreachable
- **WHEN** a person clicks "Logout" and the logout request fails
- **THEN** the session is still cleared and the browser loads `/login`
