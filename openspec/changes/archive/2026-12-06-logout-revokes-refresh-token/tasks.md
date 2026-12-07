## 1. Web app

- [x] 1.1 Add `logout()` to `src/frontend/src/lib/api.ts`: best-effort `POST /api/auth/logout` through `apiFetchRaw` with a 5-second timeout, then `clearTokens()`; tests in `tests/frontend/lib/api.test.ts` cover success, failure and no token
- [x] 1.2 The "Logout" button in `Layout.tsx` awaits `logout()` before loading `/login`
- [x] 1.3 A refresh that answers after the session was cleared or replaced stores nothing; the logout deadline covers the refresh; tests cover a hanging refresh
