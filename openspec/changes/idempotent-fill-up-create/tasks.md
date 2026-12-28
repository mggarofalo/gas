## 1. Refactor

- [ ] 1.1 Replace `IFillUpRepository.CreateAsync` with `TryCreateAsync` (returns true; the create endpoint's behaviour is unchanged and tests stay green)

## 2. API

- [ ] 2.1 Check a receipt sent with `POST /api/fill-ups` before saving the fill-up; test that an invalid receipt returns 400 and saves nothing
- [ ] 2.2 `FillUpRepository.TryCreateAsync` returns false on a primary-key collision and stops tracking the entity; `[PostgresFact]` tests cover the collision, a collision with another household's fill-up, two concurrent inserts, and that another unique violation still throws
- [ ] 2.3 `POST /api/fill-ups` accepts `id`: 201 on first use, 200 with the stored fill-up on a repeat (finished or in flight) with no second row and no YNAB call, 409 on different values, 400 on a malformed or zero id, unchanged without `id`; integration tests for each
- [ ] 2.4 An `id` taken by another household's fill-up returns the same 409 and leaves that fill-up untouched; test in `HouseholdIsolationTests`

## 3. Web app

- [ ] 3.1 `lib/uuid.ts` with a `getRandomValues` fallback; `tests/frontend/lib/uuid.test.ts`
- [ ] 3.2 `NewFillUp.tsx` creates one id per form and sends it with every Save; `tests/frontend/routes/NewFillUpIdempotency.test.tsx` checks two Saves send the same id and a new form sends another

## 4. Docs

- [ ] 4.1 Update `docs/design/api.md`, `backend.md` and `frontend.md`
