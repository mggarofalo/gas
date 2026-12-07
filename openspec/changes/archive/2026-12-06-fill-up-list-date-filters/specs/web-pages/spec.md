## REMOVED Requirements

### Requirement: Fill-up list
**Reason**: It recorded the date filter being sent under names the API ignores. Replaced by "Fill-up list and filters", which sends the names the API reads.
**Migration**: None; the page keeps the same inputs.

## ADDED Requirements

### Requirement: Fill-up list and filters
`/fill-ups` SHALL list fill-ups 15 per page, newest first, as a table at the `md` breakpoint and above and as cards below it, with "Previous" and "Next" when there is more than one page. It SHALL offer a vehicle filter and from and to date inputs, and "Clear Filters" when any is set. The dates SHALL be sent as `startDate` and `endDate`, so the list only shows fill-ups in that range, both dates included.

#### Scenario: Date filter
- **WHEN** a person sets a from date of 1 January 2026
- **THEN** the list is requested with `startDate=2026-01-01` and shows no earlier fill-ups
