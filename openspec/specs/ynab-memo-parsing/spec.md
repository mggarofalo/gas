# ynab-memo-parsing Specification

## Purpose

Covers how a YNAB transaction memo is read as fill-up data: the two memo formats, how each comma-separated part is classified as octane, price, odometer or vehicle name, and when a memo counts as unparseable. Pull, the import list and backfill all use this parser.

## Requirements

### Requirement: GAS marker is ignored
Before parsing, the parser SHALL remove every `[GAS:{32 lowercase hex digits}]` marker, then trim the memo and remove a trailing comma. A memo that is null, empty or whitespace SHALL be unparseable.

#### Scenario: Memo written by push sync
- **WHEN** the memo is `2019 Honda Civic, 87, $3.299, 45210, [GAS:0123456789abcdef0123456789abcdef]`
- **THEN** it parses as vehicle "2019 Honda Civic", octane 87, price 3.299 and odometer 45210

### Requirement: Legacy push format
A memo that matches `{gallons}gal @ ${price}/gal[, {octane} oct][, {odometer}mi]` in full SHALL parse to those gallons, price, octane and odometer, with no vehicle name. The `$` SHALL be optional, and the octane and odometer parts SHALL be optional. This format SHALL be tried first.

#### Scenario: Full legacy memo
- **WHEN** the memo is `14.500gal @ $3.500/gal, 87 oct, 45000mi`
- **THEN** gallons is 14.500, price 3.500, octane 87, odometer 45000, and vehicle name null

#### Scenario: No dollar sign
- **WHEN** the memo is `12.500gal @ 3.299/gal`
- **THEN** gallons is 12.500 and price 3.299

### Requirement: Flexible comma format
Otherwise the parser SHALL strip leading and trailing `(`, `)`, `[` and `]` characters, split on commas, trim each part and drop empty parts. Fewer than 2 parts SHALL be unparseable. Gallons SHALL be null in this format.

#### Scenario: Wrapped in parentheses
- **WHEN** the memo is `(Civic, 3.299, 45210)`
- **THEN** vehicle is "Civic", price 3.299 and odometer 45210

### Requirement: Classifying memo parts
Each part, in order, SHALL be classified as the first of these that applies and is not already filled:
1. octane: the part, without a leading `$`, is the integer 87, 89, 91 or 93;
2. price: `$` followed by a number above 0; or, without `$`, a number containing `.` that is above 0.50 and below 10;
3. odometer: the part is an integer above 1000;
4. vehicle name: the part equals a known memo name, or it does not start with `$`, is not a number and is not all digits.

#### Scenario: Any order
- **WHEN** the memo is `45210, $3.299, Civic, 91`
- **THEN** odometer is 45210, price 3.299, vehicle "Civic" and octane 91

### Requirement: Unclassified parts are ignored
A part that fits no slot, or whose slot is already filled, SHALL be ignored.

#### Scenario: Octane 88
- **WHEN** a part is `88`
- **THEN** it is not an octane, and since 88 is not above 1000 it is not an odometer either; it is ignored

#### Scenario: First vehicle-like part wins
- **WHEN** the memo is `Costco, Civic, $3.299`
- **THEN** the vehicle name is "Costco"

### Requirement: A price is required
A flexible-format memo with no price SHALL be unparseable, whatever else it contains.

#### Scenario: No price
- **WHEN** the memo is `Civic, 87, 45210`
- **THEN** it is unparseable

#### Scenario: Single part
- **WHEN** the memo is `$3.299`
- **THEN** it is unparseable, because there are fewer than 2 parts
