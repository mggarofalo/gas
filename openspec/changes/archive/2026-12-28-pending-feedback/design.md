## Context

The previous two refactors gave the web app one `Button` component (`src/frontend/src/components/Button.tsx`) that already knows about `pending`, and one place for query keys and error messages. Today `pending` means `disabled`, half opacity and a label swap. Everything here is in `src/frontend`.

## Goals / Non-Goals

**Goals:** a pressed button says it is working, keeps focus and can't be pressed twice; a long save explains itself; a row action marks only its own row.

**Non-Goals:** error placement, offline saves, query states, toasts (later changes); a mutation wrapper hook; optimistic updates.

## Decisions

- **`aria-disabled` plus a guard, not `disabled`.** A `disabled` button drops keyboard focus to the document and is skipped by screen readers, so the person loses their place exactly when they want to know what happened. `Button` sets `aria-disabled="true"` while pending and swallows clicks itself (`preventDefault`, no `onClick`), which also stops a second form submit from Enter, because browsers submit by clicking the default button. Each form's submit handler also returns early while its save is pending, so the guard does not depend on the button alone.
- **Full colour while pending.** The spinner and label carry the state. The 50% fade stays for `disabled`, which now only means "not available".
- **`useSlowPending(pending)` in `src/frontend/src/lib`** returns `null`, `"slow"` (3 s) or `"stalled"` (15 s). `SlowPendingNotice` renders it in a `role="status"` line that is always mounted, so a screen reader announces the text when it appears. The thresholds come from the save path: a fill-up save waits on YNAB, which normally answers in one to three seconds and is cut off at 60.
- **Per-row pending comes from TanStack Query's mutation cache.** One `useMutation` only reports its latest call, so pressing Approve on two rows would lose the first row's state. Each row mutation gets a `mutationKey`, and `usePendingVariables(key)` reads the variables of every pending call with `useMutationState`. No local bookkeeping.
- **The other button in a busy row is `disabled`.** While an import is being approved its Dismiss is unavailable, and the reverse. That is "not available", not "pending".

## Risks / Trade-offs

- A pending button still looks pressable to a mouse user who ignores the spinner. → It ignores the press, and the cursor shows progress.
- Fields stay editable during a save, so a person can change a value after the request has left. → The saved record shows what was sent; this matches the previous behaviour, where fields were never locked.
