## 1. Web app

- [ ] 1.1 `mustResetPassword()` in `src/frontend/src/lib/api.ts` treats the claim as set when it is `"true"` or `true`; tests in `tests/frontend/lib/api.test.ts` cover the string form the API writes
- [ ] 1.2 `Login.tsx` uses the sign-in response's `mustResetPassword`, falling back to the claim; tests in `tests/frontend/routes/Login.test.tsx` cover it
