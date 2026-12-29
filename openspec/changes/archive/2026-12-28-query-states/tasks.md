## 1. Reads that end

- [x] 1.1 `apiFetch` aborts a GET after 20 seconds with `RequestTimeoutError`; `api.test.ts` covers the abort, that a POST is not aborted, and that `apiFetchRaw` has no timeout
- [x] 1.2 Queries retry once for transient errors only, never a timeout; `queryClient.test.tsx` covers 404, 503 and timeout

## 2. Page states

- [x] 2.1 Add `components/QueryState.tsx` (delayed spinner, error panel with "Try again", not-found text, offline panel); `QueryState.test.tsx` covers each, and a failed refresh keeping the data
- [x] 2.2 Fill-up list, YNAB imports and vehicles pages use it instead of the empty state for a failed load; `FillUps.test.tsx` covers the error panel, "Try again" and the empty state
- [x] 2.3 Fill-up detail and edit pages use it instead of "Fill-up not found." except for a 404; `FillUpDetail.test.tsx` and `EditFillUp.test.tsx`
- [x] 2.4 Dashboard and YNAB settings pages use it; the new and edit fill-up forms show it when the vehicle list cannot load

## 3. Docs

- [x] 3.1 Update `docs/design/frontend.md`: the stack line for retries, the API client section for the timeout, and the "Async feedback" section for page states
