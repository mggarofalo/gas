# station-lookup Specification

## Purpose

Covers the two lookups that help fill in a station name: stations near a GPS position (`GET /api/locations/nearby`) and stations whose name matches typed text (`GET /api/stations/search`). Both are built only from the household's past fill-ups.

## Requirements

### Requirement: Nearby stations
`GET /api/locations/nearby?lat={lat}&lng={lng}` SHALL return the household's past stations within 0.5 miles of the point, using only fill-ups that have both latitude and longitude. It SHALL first keep fill-ups inside a box of ±0.5 ÷ 69.0 degrees latitude and ±0.5 ÷ 54.6 degrees longitude, then keep those whose haversine distance, with an earth radius of 3,958.8 miles, is at most 0.5 miles.

#### Scenario: Station just outside the radius
- **WHEN** the only past station is 0.6 miles away
- **THEN** the response is an empty array

#### Scenario: Missing coordinates
- **WHEN** `lat` or `lng` is missing or not a number
- **THEN** the response is 400

### Requirement: Nearby results grouped by station
Nearby results SHALL be grouped by station name and station address. Each group SHALL have `stationName`, `stationAddress`, `distanceMiles` (the closest fill-up's distance, rounded to 3 decimal places) and `visitCount` (the number of fill-ups in the group). Groups SHALL be ordered by distance, closest first.

#### Scenario: Two visits to one station
- **WHEN** a household has 2 fill-ups at "Costco", "123 Main St", 0.2 miles from the point, and one at "Shell" 0.4 miles away
- **THEN** the response lists Costco with `visitCount` 2 first, then Shell with `visitCount` 1

### Requirement: Station name search
`GET /api/stations/search?q={text}` SHALL return up to 5 past station names that contain the text, ignoring case. Each result SHALL have `stationName`, `visitCount` and `lastVisit` (the latest fill-up date, `yyyy-MM-dd`), ordered by visit count, highest first. When `q` is blank or shorter than 2 characters, it SHALL return an empty array.

#### Scenario: Case-insensitive match
- **WHEN** a household has fill-ups at "Costco Gas" and a client searches `q=cost`
- **THEN** "Costco Gas" is returned

#### Scenario: One character
- **WHEN** a client searches `q=c`
- **THEN** the response is an empty array

#### Scenario: More than five matches
- **WHEN** 7 station names match
- **THEN** only the 5 with the most visits are returned
