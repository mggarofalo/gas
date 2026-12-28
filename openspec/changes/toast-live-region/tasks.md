## 1. Toasts

- [ ] 1.1 `ToastProvider` renders always-mounted `role="status"` and `role="alert"` regions and puts each toast in the right one; error toasts are not timed out; `Toast.test.tsx` covers the regions, the persistence and the dismissal
- [ ] 1.2 Place the regions at the top under the header below `sm` and bottom-right from `sm`, with safe-area insets
- [ ] 1.3 Drop the durations passed with error toasts; route tests tell the page's own alerts from the toast region

## 2. Docs

- [ ] 2.1 Describe toasts in `docs/design/frontend.md`
