# Design

## Context

The specs were written by reading every route, component and library file under `src/frontend/src`, and the tests under `tests/frontend`. They describe what a person can do and see, not styling.

## Decisions

### Three capabilities

- `web-session` changes when sign-in or token handling changes.
- `fill-up-entry-ui` changes when the forms change. The new and edit forms share masks, suggestions, GPS and the receipt upload, so they live together.
- `web-pages` holds the read-mostly pages. Each requirement names its route, so a change to one page touches one requirement.

### Specs state current behaviour

As in `baseline-api-specs`, a requirement says what the app does now, including behaviour that looks wrong.

## Suspected bugs

1. The API writes the `must_reset_password` claim as the string `"true"`, but the route guard and the sign-in page only match the boolean `true`. A first-launch owner is never sent to `/change-password`. This was checked by serialising a token with the API's JWT library (System.IdentityModel.Tokens.Jwt 8.11.0).
2. The fill-up list sends `dateFrom` and `dateTo`; the API reads `startDate` and `endDate`, so the date filters do nothing.
3. The edit form shows a vehicle select, but neither the form nor the API changes the vehicle. It also never sends `totalCost`, so editing gallons or price leaves the total stale.
4. The dashboard charts use the 20 oldest fill-ups, not the most recent.
5. The YNAB imports `all` tab is always empty.
6. Error messages from problem documents (sign-in failure, validation errors) are shown as raw JSON, because the app reads only `message` and `error`.
7. "Logout" does not call `POST /api/auth/logout`, so the refresh token stays valid on the server for up to 30 days.
8. The change-password page accepts 8 characters, but the API requires 12, so short passwords fail only after submitting.
9. Not verified: clearing a number field registered with `valueAsNumber` (octane on the forms and vehicles page) gives `NaN`, which the form's schema may reject without showing a message.
