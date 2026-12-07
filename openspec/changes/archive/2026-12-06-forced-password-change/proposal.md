## Why

The first-launch owner is created with `MustResetPassword = true` and a password printed to the container log, but the web app never sends them to `/change-password`. The API writes the `must_reset_password` claim as the JSON string `"true"`, and the web app's guard only matches the boolean `true`, so the forced password change never happens.

## What Changes

- The route guard treats the `must_reset_password` claim as set when it is the string `"true"` (how the API writes it) or the boolean `true`.
- The sign-in page decides where to go from the sign-in response's `mustResetPassword` field, falling back to the token claim.

Out of scope: the API's token contents (the claim stays the string `"true"`/`"false"`, so the `authentication` spec is unchanged), the change-password page's 8 vs 12 character mismatch, and how the API enforces the reset server-side.

No endpoint's request or response shape changes; `src/frontend/src/lib/types.ts` already has `AuthTokens.mustResetPassword`. No EF migration or data backfill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-session`: the route guard and the sign-in page now honour the reset flag as the API sends it.

## Impact

`src/frontend/src/lib/api.ts` (`mustResetPassword`), `src/frontend/src/routes/Login.tsx`, and their tests.
