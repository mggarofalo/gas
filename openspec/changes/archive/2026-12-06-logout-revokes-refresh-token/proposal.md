## Why

The sidebar's "Logout" button only clears `localStorage`. It never calls `POST /api/auth/logout`, so the refresh token stays valid on the server for up to 30 days, and anyone holding a copy can keep minting access tokens after the person has signed out.

## What Changes

- "Logout" first calls `POST /api/auth/logout` with the current access token (refreshing it first if it has expired, as every API call does), then clears the local session and loads `/login`.
- The call is best effort: a network error, timeout (5 seconds) or error response doesn't stop the person signing out locally.

Out of scope: revoking access tokens (they stay valid until they expire, as the `authentication` spec says), and the API's logout endpoint, which already clears the refresh token.

No endpoint's request or response shape changes, and `src/frontend/src/lib/types.ts` doesn't change. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-session`: signing out now revokes the refresh token on the server.

## Impact

`src/frontend/src/lib/api.ts` (new `logout()`), `src/frontend/src/components/Layout.tsx`, and tests.
