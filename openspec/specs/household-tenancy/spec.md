# household-tenancy Specification

## Purpose

Covers the household as the tenant boundary: every user belongs to one household, every request sees and writes only its own household's data, and the first household and its Owner are created on first launch. It also covers how an existing single-user database was moved into a household.

## Requirements

### Requirement: Every user belongs to one household
Each user SHALL belong to exactly one household and have a household role of `Owner` or `Member`. A household SHALL have a name of at most 200 characters. A household that still has users SHALL NOT be deletable.

#### Scenario: Bootstrapped user
- **WHEN** the first user is created on first launch
- **THEN** that user belongs to a household and has the role `Owner`

### Requirement: Tokens must carry a household
The API SHALL reject, with 401, a bearer token that is otherwise valid but has no `household_id` claim or one that is not a GUID. Refreshing such a token with a valid refresh token SHALL issue a new access token that carries the claim.

#### Scenario: Token issued before households existed
- **WHEN** a client calls `GET /api/vehicles` with a valid token that has no `household_id` claim
- **THEN** the response is 401

#### Scenario: Refresh adds the claim
- **WHEN** that client refreshes with its valid refresh token
- **THEN** the new access token carries the user's `household_id`, and `GET /api/vehicles` with it returns 200

### Requirement: Reads see only the caller's household
During an HTTP request, every query for vehicles, fill-ups, YNAB settings, YNAB imports, YNAB account and category caches, and vehicle memo mappings SHALL return only rows of the caller's household. Fill-ups SHALL be scoped through their vehicle's household. If the request has no household, these queries SHALL return no rows. Users and households SHALL NOT be filtered, so sign-in can find a user in any household.

#### Scenario: Two households
- **WHEN** household A has vehicle V1 and household B has vehicle V2, and a member of A calls `GET /api/vehicles`
- **THEN** the response lists V1 and not V2

#### Scenario: Aggregates
- **WHEN** a member of A calls `GET /api/stats`, `GET /api/locations/nearby` or `GET /api/stations/search`
- **THEN** the results are computed only from household A's fill-ups

### Requirement: Another household's resource looks like a missing one
A request that names, by id in the path, a vehicle, fill-up, receipt, YNAB import or memo mapping of another household SHALL get the same response as for an id that does not exist (404 for lookups and writes by path id) and SHALL change nothing. A vehicle id in a request body that belongs to another household SHALL be refused the same way as an unknown vehicle id.

#### Scenario: Update another household's vehicle
- **WHEN** a member of A sends `PUT /api/vehicles/{id}` for a vehicle of B
- **THEN** the response is 404 and the vehicle is unchanged

#### Scenario: Fill-up for another household's vehicle
- **WHEN** a member of A posts a fill-up whose `vehicleId` is a vehicle of B
- **THEN** the response is 400 with a validation problem document whose `vehicleId` entry is "Vehicle not found"

#### Scenario: Another household's receipt
- **WHEN** a member of A calls `GET /api/fill-ups/{id}/receipt` for a fill-up of B
- **THEN** the response is 404

### Requirement: Creates are stamped with the caller's household
A create SHALL take its household from the caller's token. A household id in the request body SHALL be ignored.

#### Scenario: Client sends a household id
- **WHEN** a member of A posts a vehicle with a body that also contains `householdId` set to B's id
- **THEN** the vehicle is created in household A

### Requirement: Background work is not household-scoped
Work that runs outside an HTTP request, such as startup and the Paperless sync service, SHALL see rows of every household.

#### Scenario: Paperless sync across households
- **WHEN** households A and B each have a fill-up with a pending receipt
- **THEN** the Paperless sync service processes both

### Requirement: First-launch bootstrap
On startup, when no user exists and both `AdminSeed:Email` and `AdminSeed:Password` are set, the app SHALL create one `Owner` with that email and password, `EmailConfirmed` true, `MustResetPassword` true, and names from `AdminSeed:FirstName` and `AdminSeed:LastName` (defaults `Admin`, `User`). The user SHALL join the oldest household, or else a new one named `AdminSeed:HouseholdName` (default `Default`). On success the app SHALL print the email and password once.

#### Scenario: Fresh database
- **WHEN** the app starts against an empty database with `AdminSeed:Email` `admin@gastracker.local` and a password set
- **THEN** one household named `Default` exists, owned by user `admin@gastracker.local`, who must reset their password

#### Scenario: Backfilled household without users
- **WHEN** the database already has a household (from the upgrade backfill) but no users
- **THEN** the new Owner joins that household and no second household is created

#### Scenario: A user already exists
- **WHEN** any user exists, even with a different email from `AdminSeed:Email`
- **THEN** bootstrap does nothing and the existing user is unchanged

#### Scenario: Seed settings missing
- **WHEN** `AdminSeed:Email` or `AdminSeed:Password` is empty
- **THEN** bootstrap creates no user and no household, and startup continues

#### Scenario: Seed password breaks the policy
- **WHEN** `AdminSeed:Password` does not meet the password policy
- **THEN** no user and no household are created, the error is logged, and startup continues

### Requirement: Upgrade backfill into a default household
The `AddHouseholds` migration SHALL, when any users, vehicles, memo mappings or YNAB rows exist, create one household with id `6f1c2b8e-3d4a-4c5b-9e7f-0a1b2c3d4e5f` named `Default`, assign every existing row to it, and give every existing user the role `Owner`. On an empty database it SHALL create no household. Memo names, cached category ids and imported YNAB transaction ids SHALL then be unique per household rather than globally, and there SHALL be at most one YNAB settings row per household.

#### Scenario: Upgrade a populated single-user database
- **WHEN** a database with one user and two vehicles is migrated
- **THEN** a `Default` household owns the user and both vehicles, and the user is its `Owner`

#### Scenario: Same memo name in two households
- **WHEN** households A and B each map the memo name "Civic"
- **THEN** both mappings are stored

### Requirement: A fill-up id taken in another household is refused
`POST /api/fill-ups` with an `id` that belongs to another household's fill-up SHALL return 409 with the same body as a conflict with one of the caller's own fill-ups (see `fill-up-records`, "Create id conflicts"). The response SHALL contain nothing from the other household's fill-up, that fill-up SHALL NOT change, no fill-up SHALL be saved for the caller, and YNAB SHALL NOT be called.

#### Scenario: Id of another household's fill-up
- **WHEN** household A posts a valid fill-up for its own vehicle with the `id` of household B's fill-up
- **THEN** the response is 409 with only the `error` message, household B's fill-up is unchanged, and household A has no new fill-up
