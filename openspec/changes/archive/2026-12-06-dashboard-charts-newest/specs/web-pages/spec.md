## MODIFIED Requirements

### Requirement: Dashboard charts
The dashboard SHALL draw "MPG Trend" and "Price per Gallon" line charts from the 20 newest fill-ups (first page of 20 sorted by date descending), plotted oldest to newest. The MPG chart SHALL use only fill-ups with an MPG value. Each chart SHALL be shown only when it has more than one point.

#### Scenario: Long history
- **WHEN** a household has 100 fill-ups
- **THEN** the charts show the 20 newest, with the most recent at the right
