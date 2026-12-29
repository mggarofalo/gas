## ADDED Requirements

### Requirement: A fill-up id taken in another household is refused
`POST /api/fill-ups` with an `id` that belongs to another household's fill-up SHALL return 409 with the same body as a conflict with one of the caller's own fill-ups (see `fill-up-records`, "Create id conflicts"). The response SHALL contain nothing from the other household's fill-up, that fill-up SHALL NOT change, no fill-up SHALL be saved for the caller, and YNAB SHALL NOT be called.

#### Scenario: Id of another household's fill-up
- **WHEN** household A posts a valid fill-up for its own vehicle with the `id` of household B's fill-up
- **THEN** the response is 409 with only the `error` message, household B's fill-up is unchanged, and household A has no new fill-up
