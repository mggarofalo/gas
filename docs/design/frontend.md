# Frontend Design

## Stack

- React 19 + TypeScript
- Vite 8 (build tool)
- TailwindCSS 4
- TanStack Router (file-based, type-safe routing)
- TanStack Query 5 (server state, staleTime 30s; queries retry once for network errors and 408/429/5xx only; mutations use `networkMode: "always"`). The client is `src/lib/queryClient.ts`, the keys `src/lib/queryKeys.ts`
- React Hook Form + Zod 4 (via `standardSchemaResolver`)
- Recharts (dashboard charts)

## Routes

| Route                  | Component          | Purpose                                    |
| ---------------------- | ------------------ | ------------------------------------------ |
| `/login`               | LoginPage          | Email/password login                       |
| `/change-password`     | ChangePasswordPage | Forced password change on first login      |
| `/`                    | DashboardPage      | Stats cards + MPG chart + price chart + recent fill-ups |
| `/fill-ups`            | FillUpsPage        | Paginated, sortable, filterable list       |
| `/fill-ups/new`        | NewFillUpPage      | Create fill-up form; sends one `id` per form so a repeated Save is not a second fill-up |
| `/fill-ups/:id`        | FillUpDetailPage   | Detail with sync badges and YNAB retry     |
| `/fill-ups/:id/edit`   | EditFillUpPage     | Edit fill-up form                          |
| `/vehicles`            | VehiclesPage       | Inline edit/add/deactivate                 |
| `/settings/ynab`       | YnabSettingsPage   | Connect YNAB, select plan/account/category |
| `/settings/ynab/imports` | YnabImportsPage  | Pull queue, per-import editing, approve/dismiss |

## Auth Flow

- Tokens stored in `localStorage` under `gas_access_token` / `gas_refresh_token`
- `apiFetch` wrapper proactively refreshes on expiry and retries on 401
- Concurrent refresh calls deduplicated via a module-level promise
- `requireAuth()` guard on TanStack Router redirects to `/login` on missing token
- Also enforces `MustResetPassword` redirect to `/change-password`

## Shared Components

- **Layout**: Sidebar nav + mobile hamburger drawer
- **Spinner**: Loading indicator. `size="sm"` sits beside a label and takes the text colour; `label` is what screen readers hear
- **Button**: For any action that can be pending (see "Async feedback"). Static buttons stay plain `<button>`s
- **EmptyState**: No-data placeholder, only for data that loaded and is empty
- **QueryState**: What a page shows in place of data it does not have (see "Async feedback")
- **Toast**: Context + hook for notifications. Toasts are added to two live
  regions that are always mounted (`role="status"`, and `role="alert"` for
  errors), because a screen reader announces additions to an existing region.
  Success and info toasts leave after 4 seconds; error toasts stay until
  dismissed. On a phone they sit at the top under the header, clear of a
  form's buttons; from `sm` up, bottom right. In tests, `tests/frontend/pageAlert.ts`
  finds a page's own alert without the toast region
- **CurrencyInput**: Controlled numeric input with an ATM-style progressive mask (see below)

### CurrencyInput and the number mask

`src/lib/numberMask.ts` holds the mask; `CurrencyInput` is the input that wears it.

- The user types digits only. They fill in from the right, so with `decimals={3}`
  the keystrokes 3, 4, 5, 9 read `0.003`, `0.034`, `0.345`, `3.459`. The decimal
  point and thousands separators are placed as you go; there is no way to type
  them, and no blur-time reformat.
- `decimals={0}` gives a whole-number field with comma grouping — that's the
  odometer.
- Backspace removes the rightmost digit; deleting them all empties the field.
- The value handed to the form is canonical (`"3.459"`, `""` when blank), never
  the display string with separators.
- `type="text"` + `inputMode="numeric"` gets iOS Safari's number pad. `type="number"`
  brings up the full keyboard there, which is what this replaced.

## Async feedback

The behaviour is specified in `openspec/specs/web-async-feedback`. The pieces:

- **A pending button** (`Button` with `pending` and `pendingLabel`) shows a small
  spinner and the pending label at full colour. It is `aria-disabled`, not
  `disabled`, so it keeps keyboard focus, and it swallows clicks itself, which
  also blocks a second submit by Enter. Each form's submit handler returns
  early while its save is pending as well. `disabled` (faded) now only means
  "not available".
- **A slow save** explains itself: `SlowPendingNotice` under the save button
  uses `useSlowPending` (`src/lib/useSlowPending.ts`) to say "Still saving…"
  after 3 seconds and "Taking longer than usual. Keep this page open." after 15.
  A fill-up save waits for the YNAB push, so this is a normal case.
- **Row actions** (vehicle Deactivate/Reactivate, import Approve/Dismiss) mark
  only their own row. Each mutation has a `mutationKey`, and
  `usePendingVariables(key)` (`src/lib/usePendingVariables.ts`) lists the ids of
  every call still running. The mutation's `onSuccess` returns the invalidation
  promise, so the row stays pending until the list has reloaded.
- **A failed form save** is shown by `FormError` inside the form, above the
  save button (above the form on sign in and change password): `role="alert"`,
  focused when it appears. It renders the mutation's own `error` through
  `errorMessage`, so it clears when the next save starts. Forms that reuse one
  mutation across openings (vehicle edit, import edit, YNAB token) call
  `mutation.reset()` when they open. Row actions still report errors as toasts.
- **Saves ignore the browser's offline flag.** `lib/queryClient.ts` sets
  mutations to `networkMode: "always"`. TanStack Query's default would hold an
  offline save as pending until the connection returns; this way `fetch` fails
  and the form shows "Couldn't reach the server".
- **A new fill-up reports its YNAB outcome** in a second toast, from the
  `ynabSyncStatus` and `ynabSyncError` of the create response.
- **Page states.** A page tests `data === undefined`, never `isLoading`, and
  returns `<QueryState query={query} />` for it. `QueryState` shows an error
  panel with "Try again" for a failed load (or the page's `notFoundMessage` for
  a 404), "You're offline" for a paused one, and otherwise a spinner that waits
  200 ms. Because a page with data never renders it, a failed background
  refresh leaves the data on screen. A page with two required queries passes
  the first that has no data. The empty state is only for data that arrived
  empty.
- **Paging and filtering** on the fill-up list and the imports page use
  `placeholderData: keepPreviousData`: the rows on screen stay, dimmed, in a
  region marked `aria-busy`, until the new ones replace them. The page
  indicator is a polite live region ("Page 2 of 5").

## Dashboard

- 4 stat cards: total fill-ups, total miles, average MPG, average price per gallon
- MPG over time line chart (Recharts)
- Price per gallon over time line chart
- Recent 5 fill-ups table

## Fill-Up Form

- Vehicle selector dropdown
- Date picker
- Odometer miles input (CurrencyInput, `decimals={0}` — comma-grouped whole miles)
- Gallons input (CurrencyInput, 3 decimals)
- Price per gallon input (CurrencyInput, 3 decimals)
- Total cost input (CurrencyInput, 2 decimals; gallons are derived from total ÷ price)
- Octane grade selector (87/89/91/93, defaults from vehicle)
- Station name with autocomplete (searches `/api/stations/search`)
- Station address
- GPS location (browser geolocation prompt + nearby station suggestions). The last
  fix is remembered in `localStorage` under `gas_last_position` for 5 minutes
  (`src/lib/geolocation.ts`), so a second request inside that window reuses it
  instead of raising another Safari permission prompt. When a remembered fix is
  used, the form offers a "Remembered — refresh" link to force a live read.
  `clearTokens()` drops the remembered fix on sign-out.
- Receipt file upload (image/PDF)
- Notes textarea
- YNAB account/category selectors (when YNAB enabled)

## Fill-Up List

- Desktop: table with sortable column headers
- Mobile: card layout
- Filters: vehicle dropdown, date range
- Pagination controls
- Each row shows: date, vehicle, station, gallons, price, total, MPG, trip miles

## YNAB Imports Page

- Pull button to trigger sync from YNAB
- Per-import inline editing (gallons, price, octane, odometer, vehicle)
- Approve single / approve all / dismiss buttons
- Vehicle memo mappings management section
- Status tabs: pending, approved, dismissed

## API Client

Single `apiFetch` function that:
1. Adds `Authorization: Bearer {token}` header
2. Checks if token is expiring soon (< 60s) and proactively refreshes
3. On 401 response: refreshes and retries once
4. On refresh failure: clears tokens and redirects to `/login`
5. Returns typed JSON response
6. Aborts a GET that has had no answer for 20 seconds and throws
   `RequestTimeoutError`. Writes have no timeout: aborting one would not stop
   the server, and the person would send it again. `apiFetchRaw` (receipt
   download and upload) has none either.

`errorMessage(err, fallback)` is the one place that turns a failure into text
for the user, and `isTransient(err)` the one place that says whether trying
again could help.

## Zod 4 Integration

Uses `standardSchemaResolver` from `@hookform/resolvers` (not the Zod-specific resolver). This works because Zod 4 implements the Standard Schema interface.
