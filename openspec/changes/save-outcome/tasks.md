## 1. Failed form save

- [ ] 1.1 Add `components/FormError.tsx` (alert, focused on appearing); `FormError.test.tsx`
- [ ] 1.2 New and edit fill-up forms show the mutation's error in `FormError` above the save button and drop the error toast; new `NewFillUp.test.tsx`, extend `EditFillUp.test.tsx`
- [ ] 1.3 Vehicle, YNAB token, YNAB settings and import edit forms do the same, and reset their mutation when the form closes or switches; extend `Vehicles.test.tsx`
- [ ] 1.4 Sign in and change password use `FormError` for their existing error

## 2. Save while offline

- [ ] 2.1 Set mutations to `networkMode: "always"` in `lib/queryClient.ts`; `queryClient.test.tsx` shows an offline mutation failing instead of pausing

## 3. YNAB outcome

- [ ] 3.1 Type the create response as `FillUp` and raise the YNAB outcome toast; `NewFillUp.test.tsx` covers synced, failed, pending and none

## 4. Docs

- [ ] 4.1 Add save outcomes to the "Async feedback" section of `docs/design/frontend.md`
