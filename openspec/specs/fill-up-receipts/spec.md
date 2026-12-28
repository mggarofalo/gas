# fill-up-receipts Specification

## Purpose

Covers the receipt file attached to a fill-up: which files are accepted, where they are stored in the S3-compatible bucket, attaching one on create, replacing one, and downloading it through the API. Sending receipts on to Paperless-ngx is covered by `paperless-archival`.

## Requirements

### Requirement: Accepted receipt files
A receipt SHALL be at most 10 MB (10,485,760 bytes) and SHALL have a declared content type of `image/jpeg`, `image/png`, `image/webp` or `application/pdf`. A larger file SHALL be refused with 400 and a `receipt` entry "File exceeds 10 MB limit". Another type SHALL be refused with 400 and a `receipt` entry "File type {type} not allowed".

#### Scenario: HEIC photo
- **WHEN** a client uploads a receipt with content type `image/heic`
- **THEN** the response is 400 with `receipt` "File type image/heic not allowed"

#### Scenario: Exactly 10 MB
- **WHEN** a client uploads a 10,485,760-byte PDF
- **THEN** the file is accepted

### Requirement: Storage location
A receipt SHALL be stored in the bucket `S3:BucketName` (default `gas-receipts`) under the key `{vehicleId}/{fillUpId}/{original file name}`, with the declared content type. The fill-up SHALL store that key as its receipt path.

#### Scenario: Key
- **WHEN** a receipt named `costco.jpg` is stored for fill-up F of vehicle V
- **THEN** the object key is `V/F/costco.jpg`

### Requirement: Receipt on create
When `POST /api/fill-ups` includes a `receipt` file, the API SHALL check the file before it saves the fill-up. An invalid file SHALL return 400 with a validation problem document keyed `receipt`, and no fill-up SHALL be saved. A valid file SHALL be stored after the fill-up is saved, the fill-up's Paperless status set to `pending`, and the fill-up saved again. A receipt sent with a repeated create (see `fill-up-records`, "Repeated create") SHALL be ignored.

#### Scenario: Valid receipt on create
- **WHEN** a client posts a valid fill-up with a 2 MB JPEG receipt
- **THEN** the response is 201, `receiptUrl` is set and `paperlessSyncStatus` is `pending`

#### Scenario: Invalid receipt on create
- **WHEN** a client posts a valid fill-up with a `text/plain` receipt
- **THEN** the response is 400 with a `receipt` entry, and no fill-up exists for that data

### Requirement: Attaching or replacing a receipt
`PUT /api/fill-ups/{id}/receipt` SHALL accept `multipart/form-data` with a `receipt` file and return 200 with the fill-up. `PUT /api/fill-ups/{id}` with a `receipt` file SHALL do the same as part of the update. In both cases the API SHALL upload the new object, then save the new path with Paperless status `pending`, zero attempts and no error, and only then delete the old object. When the new file has the same name as the old one, the object SHALL be overwritten in place and not deleted.

#### Scenario: First receipt
- **WHEN** a client puts a valid receipt on a fill-up that has none
- **THEN** the response is 200 with `receiptUrl` set and `paperlessSyncStatus` `pending`

#### Scenario: Different file name
- **WHEN** a fill-up has `old.jpg` and a client puts `new.jpg`
- **THEN** the fill-up's path points at `new.jpg` and the `old.jpg` object is deleted after the save

#### Scenario: Same file name
- **WHEN** a fill-up has `receipt.jpg` and a client puts a new `receipt.jpg`
- **THEN** the object holds the new bytes and is still retrievable

#### Scenario: Missing file
- **WHEN** a client calls `PUT /api/fill-ups/{id}/receipt` with no `receipt` file
- **THEN** the response is 400 with `receipt` "A receipt file is required"

#### Scenario: Unknown fill-up
- **WHEN** the fill-up does not exist
- **THEN** the response is 404

### Requirement: Replacement never loses the stored receipt
If the upload fails, the fill-up SHALL keep its old path and the old object SHALL stay retrievable. If saving the new path fails, the old path and object SHALL stay. If deleting the old object fails after the save, the request SHALL still succeed and the failure SHALL be logged as a warning.

#### Scenario: Upload fails
- **WHEN** storage rejects the new upload
- **THEN** the request fails and `GET /api/fill-ups/{id}/receipt` still returns the old file

#### Scenario: Cleanup fails
- **WHEN** the new receipt is saved but deleting the old object throws
- **THEN** the response is 200 and the new receipt is retrievable

### Requirement: Downloading a receipt
`GET /api/fill-ups/{id}/receipt` SHALL stream the stored object through the API, with range requests supported and the file name from the object key. The content type SHALL come from the file extension: `.jpg` or `.jpeg` as `image/jpeg`, `.png` as `image/png`, `.webp` as `image/webp`, `.pdf` as `application/pdf`, and anything else as `application/octet-stream`. It SHALL return 404 when the fill-up does not exist or has no receipt.

#### Scenario: PDF receipt
- **WHEN** a client downloads a receipt stored as `.../statement.PDF`
- **THEN** the response is 200 with content type `application/pdf`

#### Scenario: No receipt
- **WHEN** the fill-up has no receipt
- **THEN** the response is 404

### Requirement: Bucket creation on startup
On startup the app SHALL create the receipt bucket when it does not exist. If storage cannot be reached, the app SHALL print a warning and keep starting.

#### Scenario: Storage not ready at startup
- **WHEN** S3 storage is unreachable while the app starts
- **THEN** the app starts and prints "Warning: Could not ensure S3 storage bucket exists: ..."
