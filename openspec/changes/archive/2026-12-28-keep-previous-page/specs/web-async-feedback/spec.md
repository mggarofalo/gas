## ADDED Requirements

### Requirement: Paging and filtering
While the fill-up list or the YNAB imports list is loading another page or a changed filter, the rows already on screen SHALL stay, dimmed, in a region marked `aria-busy="true"`, until the new rows replace them. The spinner SHALL NOT replace them. The page indicator SHALL be a polite live region whose text reads "Page {n} of {total}" to a screen reader. If the new load fails, the error panel SHALL replace the rows.

#### Scenario: Next page
- **WHEN** a person presses "Next" on the fill-up list and page 2 has not arrived yet
- **THEN** page 1's rows are still shown, dimmed, in a region with `aria-busy="true"`, and the indicator reads "Page 2 of 3"

#### Scenario: Page arrives
- **WHEN** page 2 arrives
- **THEN** its rows replace page 1's, at full strength, and the region is no longer busy

#### Scenario: Filter change
- **WHEN** a person picks a vehicle in the fill-up list's filter
- **THEN** the unfiltered rows stay, dimmed, until the filtered rows arrive
