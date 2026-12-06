# Proposal

No Plane issue: this is a docs-only change that seeds specs.

## Why

The API's baseline specs land in a separate PR (`baseline-api-specs`). The web app in `src/frontend` has its own behaviour that a future change needs to write a delta against: session handling, the fill-up forms and what each page offers.

## What Changes

- Adds baseline specs for 3 web app capabilities. Every requirement is ADDED.
- The specs describe current behaviour, read from `src/frontend/src` and `tests/frontend` at commit 2c6e3ed. Where the app looks wrong, the spec states what it does, and design.md lists the suspected bug.
- Out of scope:
  - Any code change, including fixes for the suspected bugs.
  - Visual styling, colours and exact layout classes.
  - API behaviour, which `baseline-api-specs` covers.

No endpoint changes, no EF migration and no data backfill.

## Capabilities

### New Capabilities

- `web-session`: token storage, session restore, refresh, 401 handling, route guards, sign-in, change password and sign-out in the browser.
- `fill-up-entry-ui`: the new and edit fill-up forms, number-pad masks, station suggestions, GPS, YNAB pickers and the background receipt upload.
- `web-pages`: layout, theme, version badge, dashboard, fill-up list and detail, vehicles, YNAB settings and YNAB imports pages.

### Modified Capabilities

None.

## Impact

- Files added: 3 spec files. No runtime effect.
