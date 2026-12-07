# web-pages Specification

## Purpose

Covers the web app's pages other than sign-in and the fill-up forms: the layout and navigation, theme, version badge, dashboard, fill-up list and detail, vehicles, YNAB settings and YNAB imports. It states which API features each page offers and which it does not.

## Requirements

### Requirement: Layout and navigation
Signed-in pages SHALL share a sidebar with links to Dashboard (`/`), Fill-Ups (`/fill-ups`), New Fill-Up (`/fill-ups/new`), Vehicles (`/vehicles`), YNAB Imports (`/ynab/imports`) and YNAB Settings (`/ynab/settings`), plus a theme button, a Change Password link, a Logout button and the version badge. A link SHALL be highlighted only when the path matches it exactly. Below the `lg` breakpoint the sidebar SHALL be hidden behind a menu button and close when a link is chosen.

#### Scenario: Detail page highlighting
- **WHEN** a person is on `/fill-ups/{id}`
- **THEN** no sidebar link is highlighted

### Requirement: Theme
The theme button SHALL cycle Light, Dark, System and store the choice in `localStorage` under `gas_theme` (default System). System SHALL follow the device's colour-scheme preference and change with it. Dark SHALL be applied by putting the `dark` class on the `<html>` element.

#### Scenario: Device switches to dark
- **WHEN** the theme is System and the device switches to dark mode
- **THEN** the app switches to dark without a reload

### Requirement: Version badge
The sidebar SHALL show "Gas Tracker v{version}" from `/health`, or "Gas Tracker dev" when the version is `dev`, with the commit as a tooltip when there is one. It SHALL show nothing when `/health` gives no version.

#### Scenario: Released build
- **WHEN** `/health` reports version 1.30.1
- **THEN** the sidebar shows "Gas Tracker v1.30.1"

### Requirement: Dashboard
`/` SHALL show 8 stat cards (Total Fill-Ups, Total Gallons, Total Cost, Total Miles, Avg MPG, Avg Price/Gal, Avg Cost/Fill-Up, Cost/Mile) from `/api/stats`, with "--" for null values. A vehicle select (All Vehicles plus active vehicles) SHALL filter the cards, charts and recent list. It SHALL list the 5 most recent fill-ups and, when no vehicle is selected, the active vehicles.

#### Scenario: Empty household
- **WHEN** a household has no fill-ups
- **THEN** the cards show 0 and "--", and "No fill-ups yet." is shown

### Requirement: Dashboard charts
The dashboard SHALL draw "MPG Trend" and "Price per Gallon" line charts from the 20 newest fill-ups (first page of 20 sorted by date descending), plotted oldest to newest. The MPG chart SHALL use only fill-ups with an MPG value. Each chart SHALL be shown only when it has more than one point.

#### Scenario: Long history
- **WHEN** a household has 100 fill-ups
- **THEN** the charts show the 20 newest, with the most recent at the right

### Requirement: Fill-up detail
`/fill-ups/{id}` SHALL show the fill-up's fields, trip miles and MPG to 1 decimal place, cost per mile to 3, the Paperless and YNAB statuses as badges, the Paperless error and synced time, and the YNAB account and category names. "View Receipt" SHALL download the receipt with the session's token and open it in a new tab. The page SHALL NOT offer delete, Paperless resync or YNAB retry, and SHALL NOT show the YNAB error.

#### Scenario: View a receipt
- **WHEN** a person clicks "View Receipt"
- **THEN** a new tab opens the receipt from a blob URL, which is released after 60 seconds

### Requirement: Vehicles page
`/vehicles` SHALL list all vehicles, active and inactive (inactive ones dimmed, with an "Inactive" badge). It SHALL let a person add a vehicle (year defaults to the current year), edit one, deactivate one after the browser confirm "Deactivate this vehicle?", and reactivate one without a confirm. The form SHALL check year from 1900 to 2100 and require make and model.

#### Scenario: Deactivate
- **WHEN** a person clicks "Deactivate" and confirms
- **THEN** the vehicle shows as Inactive and "Vehicle deactivated" appears

### Requirement: YNAB settings page
`/ynab/settings` SHALL show whether a token is connected, with its masked value, and let the person add or replace the token. When connected, it SHALL let them turn sync on or off and choose the budget, default account and default category from live YNAB lists, and save. "Pull from YNAB" SHALL start a pull and show "YNAB import pull started" without the counts. The page SHALL NOT offer removing the connection.

#### Scenario: Choose a budget
- **WHEN** a person picks a different budget
- **THEN** the account and category lists reload for that budget

### Requirement: YNAB imports page
`/ynab/imports` SHALL list imports 20 per page with status tabs `pending`, `approved`, `dismissed` and `all`, and a "Sync Now" button that runs a pull. Each pending import SHALL offer Edit, Approve and Dismiss; dismiss has no confirm. Edit SHALL change gallons, price, octane, odometer and vehicle (active vehicles only). The page SHALL NOT offer approve-all, reset, backfill or memo mappings.

#### Scenario: "all" tab
- **WHEN** a person opens the `all` tab
- **THEN** the list is empty, because the API has no "all" filter

#### Scenario: Approve
- **WHEN** a person approves a complete import
- **THEN** "Import approved and fill-up created" appears and the import leaves the pending tab

### Requirement: Fill-up list and filters
`/fill-ups` SHALL list fill-ups 15 per page, newest first, as a table at the `md` breakpoint and above and as cards below it, with "Previous" and "Next" when there is more than one page. It SHALL offer a vehicle filter and from and to date inputs, and "Clear Filters" when any is set. The dates SHALL be sent as `startDate` and `endDate`, so the list only shows fill-ups in that range, both dates included.

#### Scenario: Date filter
- **WHEN** a person sets a from date of 1 January 2026
- **THEN** the list is requested with `startDate=2026-01-01` and shows no earlier fill-ups
