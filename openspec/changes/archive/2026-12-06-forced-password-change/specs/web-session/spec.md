## MODIFIED Requirements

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
