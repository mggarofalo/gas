## 1. Pending button

- [x] 1.1 `Button` shows a small spinner and the pending label at full colour, sets `aria-disabled` instead of `disabled` and swallows clicks while pending; `Button.test.tsx` covers focus kept, click ignored and form submit blocked
- [x] 1.2 Every form's submit handler returns early while its save is pending; update `FillUpDetail.test.tsx` and `Login.test.tsx` to expect `aria-disabled`

## 2. Slow save notice

- [x] 2.1 Add `lib/useSlowPending.ts` (3 s, 15 s) and `components/SlowPendingNotice.tsx`; `useSlowPending.test.tsx` covers both thresholds and the reset with fake timers
- [x] 2.2 Show the notice under the save button of the new and edit fill-up, vehicle, YNAB token, YNAB settings, import edit, sign-in and change-password forms

## 3. Row actions

- [x] 3.1 Add `lib/usePendingVariables.ts`; vehicles Deactivate and Reactivate show pending on their own row; new `Vehicles.test.tsx`
- [x] 3.2 YNAB imports Approve and Dismiss show pending on their own row and disable the row's other action only; new `YnabImports.test.tsx`
- [x] 3.3 "View Receipt" shows pending while the receipt downloads

## 4. Docs

- [x] 4.1 Describe `Button`, the slow-save notice and row actions in `docs/design/frontend.md`
