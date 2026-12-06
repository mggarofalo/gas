# authentication Specification

## Purpose

Covers how a person signs in to the API under `/api/auth`: password sign-in, the JWT access token and refresh token it issues, refreshing, signing out, changing a password, and the password policy. Household membership carried in the token is covered by `household-tenancy`.

## Requirements

### Requirement: Password sign-in
`POST /api/auth/login` SHALL accept `{ email, password }` without authentication. When the email belongs to a user and the password matches, it SHALL return 200 with `{ accessToken, refreshToken, expiresIn, mustResetPassword, tokenType }`, where `tokenType` is `"Bearer"` and `expiresIn` is the access-token lifetime in seconds. It SHALL record the sign-in time in the user's `LastLoginAt`.

#### Scenario: Correct credentials
- **WHEN** a user posts their email and correct password
- **THEN** the response is 200 with an access token, a refresh token, `expiresIn` of 3600 under the default settings, and `tokenType` `"Bearer"`

#### Scenario: Wrong password
- **WHEN** a user posts a correct email with a wrong password
- **THEN** the response is 401 with a problem document whose `detail` is "Invalid credentials"

#### Scenario: Unknown email
- **WHEN** someone posts an email that no user has
- **THEN** the response is 401 with `detail` "Invalid credentials", the same as a wrong password

#### Scenario: Missing fields
- **WHEN** the email or the password is empty or whitespace
- **THEN** the response is 400 with a validation problem document whose message is "Email and password are required"

### Requirement: Access token contents
The access token SHALL be a JWT signed with HMAC-SHA256 using `Jwt:Key`, with issuer `Jwt:Issuer` (default `gas-api`) and audience `Jwt:Audience` (default `gas-app`). It SHALL expire `Jwt:AccessTokenExpiryMinutes` after issue (default 60). It SHALL carry these claims: `sub` (user id), `email`, `jti` (a new GUID per token), `must_reset_password` (the string `"true"` or `"false"`), and `household_id` (the user's household GUID).

#### Scenario: Claims of a fresh token
- **WHEN** a user whose `MustResetPassword` is true signs in
- **THEN** the access token carries `must_reset_password` with the JSON string value `"true"`, and `household_id` equal to the user's household id

### Requirement: Token validation on protected endpoints
Every endpoint except `/api/auth/login`, `/api/auth/refresh` and `/health` SHALL require a bearer access token. The API SHALL check issuer, audience, signature and lifetime with zero clock skew. A missing, expired or invalid token SHALL get 401.

#### Scenario: No token
- **WHEN** a request to `GET /api/vehicles` has no `Authorization` header
- **THEN** the response is 401

#### Scenario: Token one second past expiry
- **WHEN** a request carries an access token whose `exp` passed one second ago
- **THEN** the response is 401, because no clock skew is allowed

### Requirement: Refresh tokens
Each token issue SHALL also create a refresh token: 64 random bytes, Base64-encoded. The user record SHALL store only the latest refresh token and its expiry, `Jwt:RefreshTokenExpiryDays` after issue (default 30). Issuing new tokens SHALL replace the stored refresh token, so earlier refresh tokens stop working.

#### Scenario: Second sign-in replaces the first refresh token
- **WHEN** a user signs in twice and then tries to refresh with the refresh token from the first sign-in
- **THEN** the refresh is refused with 401

### Requirement: Refreshing an access token
`POST /api/auth/refresh` SHALL accept `{ accessToken, refreshToken }` without authentication. The access token SHALL be validated for issuer, audience and signature but not for lifetime, so an expired token is accepted. The user is read from the token's `sub` claim. When the refresh token equals the user's stored token and has not expired, the endpoint SHALL return 200 with the same body as sign-in and a new pair of tokens.

#### Scenario: Valid refresh
- **WHEN** a client posts an expired access token and the matching unexpired refresh token
- **THEN** the response is 200 with a new access token and a new refresh token

#### Scenario: Tampered access token
- **WHEN** the access token's signature does not verify with `Jwt:Key`
- **THEN** the response is 401 with `detail` "Invalid access token"

#### Scenario: Wrong or expired refresh token
- **WHEN** the refresh token does not match the stored one, or its expiry has passed
- **THEN** the response is 401 with `detail` "Invalid or expired refresh token"

#### Scenario: Missing fields
- **WHEN** either token is empty or whitespace
- **THEN** the response is 400 with a validation problem document whose message is "Both tokens are required"

### Requirement: Signing out
`POST /api/auth/logout` SHALL require authentication. It SHALL clear the caller's stored refresh token and its expiry and return 204. The access token itself stays valid until it expires.

#### Scenario: Sign out then refresh
- **WHEN** a signed-in user calls logout and then tries to refresh with their old refresh token
- **THEN** logout returns 204 and the refresh returns 401

#### Scenario: Sign out without a token
- **WHEN** logout is called with no access token
- **THEN** the response is 401

### Requirement: Changing a password
`POST /api/auth/change-password` SHALL require authentication and accept `{ currentPassword, newPassword }`. When the current password is correct and the new one meets the password policy, it SHALL change the password, set `MustResetPassword` to false, and return 200 with new tokens in the sign-in body shape, with `mustResetPassword` false.

#### Scenario: Successful change
- **WHEN** a user posts their correct current password and a new password that meets the policy
- **THEN** the response is 200 with new tokens and `mustResetPassword` false, and the old password no longer signs in

#### Scenario: Wrong current password
- **WHEN** the current password is wrong
- **THEN** the response is 400 with a validation problem document keyed by the Identity error code (for example `PasswordMismatch`)

#### Scenario: Missing fields
- **WHEN** either password is empty or whitespace
- **THEN** the response is 400 with a validation problem document whose message is "Both passwords are required"

### Requirement: Password policy
A password SHALL be at least 12 characters and SHALL contain at least one digit, one uppercase letter, one lowercase letter and one non-alphanumeric character. A new password that breaks a rule SHALL be refused with 400 and one validation entry per broken rule, keyed by the Identity error code.

#### Scenario: Too short
- **WHEN** a user changes their password to `Abc1!` (5 characters)
- **THEN** the response is 400 with a `PasswordTooShort` entry

#### Scenario: No symbol
- **WHEN** a user changes their password to `Abcdefghijk1` (no non-alphanumeric character)
- **THEN** the response is 400 with a `PasswordRequiresNonAlphanumeric` entry

### Requirement: Forced password change flag is advisory on the server
The API SHALL report `MustResetPassword` in the sign-in, refresh and change-password responses and in the `must_reset_password` claim. The API SHALL NOT block any endpoint because the flag is true; enforcing the change is the web app's job.

#### Scenario: First-launch owner calls the API
- **WHEN** the bootstrapped owner, whose `MustResetPassword` is true, calls `GET /api/vehicles` with a valid token
- **THEN** the response is 200
