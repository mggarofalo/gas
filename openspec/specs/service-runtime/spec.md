# service-runtime Specification

## Purpose

Covers how the app is packaged, configured and started: the container image, the Compose stack and its generated secrets, startup steps, the `/health` endpoint, serving the web app, CORS, and the database backup job. Behaviour behind each API route is covered by the other specs.

## Requirements

### Requirement: Container image
The image SHALL contain the API and the built web app (served from `wwwroot`), listen on port 8080 over HTTP, run with `ASPNETCORE_ENVIRONMENT=Production` by default, and be built for `linux/amd64` and `linux/arm64`. It SHALL take `APP_VERSION` (default `dev`) and `APP_COMMIT` (default empty) as build arguments and expose them as environment variables. Its health check SHALL request `http://localhost:8080/health` every 30 seconds with a 5-second timeout, a 30-second start period and 3 retries.

#### Scenario: Local build
- **WHEN** the image is built without build arguments
- **THEN** `/health` reports `version` `dev` and `commit` null

### Requirement: Generated secrets
On first `docker compose up`, the `init` service SHALL create, in the `secrets` volume, any of `pg_password`, `s3_access_key`, `s3_secret_key` and `jwt_key` that is missing, each 48 characters from `A-Za-z0-9+/`. It SHALL create `admin_password`, when missing, as 44 letters and digits followed by `@A1!`, so it meets the password policy. It SHALL never overwrite an existing secret file.

#### Scenario: Restart keeps secrets
- **WHEN** the stack is brought up a second time
- **THEN** every secret file keeps its original value

### Requirement: Secrets bridge at container start
The entrypoint SHALL set the time zone from `TZ` when that zone exists. It SHALL build `ConnectionStrings__Default` from `/secrets/pg_password` and `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB` and `POSTGRES_USER` (defaults `db`, `5432`, `gastracker`, `gas`). It SHALL set `Jwt__Key` from `/secrets/jwt_key` with all whitespace removed, and `AdminSeed__Password` from `/secrets/admin_password` with line breaks removed. A missing secret file SHALL leave the matching setting to the environment.

#### Scenario: No database password file
- **WHEN** `/secrets/pg_password` is missing
- **THEN** the entrypoint prints a warning and the app uses `ConnectionStrings__Default` from the environment

### Requirement: S3 credentials with legacy fallback
The entrypoint SHALL set `S3__AccessKey` and `S3__SecretKey` from `/secrets/s3_access_key` and `/secrets/s3_secret_key`, and SHALL fall back to `/secrets/minio_access_key` and `/secrets/minio_secret_key` for each one that is missing.

#### Scenario: Upgraded MinIO install
- **WHEN** only `/secrets/minio_access_key` and `/secrets/minio_secret_key` exist
- **THEN** the app uses them as its S3 credentials

### Requirement: Required and default configuration
Startup SHALL fail when `Jwt:Key` is not set. S3 settings SHALL be read from the `S3` section, with any legacy `MinIO` section values used where `S3` does not set them; defaults are endpoint `s3mock:9090`, bucket `gas-receipts`, no TLS, path-style addressing and signing region `us-east-1`.

#### Scenario: No JWT key
- **WHEN** the app starts without `Jwt:Key`
- **THEN** it stops with "Jwt:Key is required"

### Requirement: Startup sequence
Before serving requests the app SHALL, in order: apply pending EF Core migrations to PostgreSQL, run the first-launch household bootstrap, and make sure the receipt bucket exists. Data Protection keys SHALL persist to `DataProtection:KeysPath` (default `/dp-keys`), which is created when missing.

#### Scenario: Upgrade
- **WHEN** a new image starts against a database from an older release
- **THEN** the missing migrations are applied before the first request is served

### Requirement: Health endpoint
`GET /health` SHALL be anonymous and return JSON `{ status, version, commit, checks }`. `version` SHALL be `APP_VERSION`, or `dev` when empty; `commit` SHALL be `APP_COMMIT`, or null. `checks` SHALL list `{ name, status, description, duration }` for `postgresql` (database reachable) and `s3` (bucket location readable, else described as "S3 storage is unreachable"). `status` SHALL be `Healthy` with HTTP 200 only when every check is healthy, else `Unhealthy` with HTTP 503.

#### Scenario: Storage down
- **WHEN** S3 storage is unreachable
- **THEN** `/health` returns 503 with `status` `Unhealthy` and an `s3` check described as "S3 storage is unreachable"

#### Scenario: Released image
- **WHEN** the image was built with `APP_VERSION=1.30.1` and a commit SHA
- **THEN** `/health` reports `version` `1.30.1` and that commit

### Requirement: Web app hosting
The app SHALL serve the built web app's static files and SHALL answer any other path that is not an API route, `/health` or a file with `index.html`, so client-side routes load on refresh. The OpenAPI document SHALL be served only in the `Development` environment.

#### Scenario: Deep link
- **WHEN** a browser loads `/fill-ups/new` directly
- **THEN** the response is the web app's `index.html`

### Requirement: CORS
The app SHALL allow cross-origin requests, with any header and method, from the single origin in `AllowedOrigins` (default `http://localhost:5173`). The value `*` SHALL allow any origin. The value is not split on commas.

#### Scenario: Compose default
- **WHEN** `AllowedOrigins` is `*`
- **THEN** a request from any origin is allowed

#### Scenario: Two origins
- **WHEN** `AllowedOrigins` is `https://a.example,https://b.example`
- **THEN** neither origin is allowed, because the whole string is treated as one origin

### Requirement: Database backup job
The `backup` Compose profile SHALL run `scripts/backup.sh`, which writes a gzipped `pg_dump` of the database to `/backups/gastracker_{yyyyMMdd_HHmmss}.sql.gz` in the `backups` volume and then deletes all but the 30 newest backups.

#### Scenario: Thirty-first backup
- **WHEN** a backup runs while 30 backups already exist
- **THEN** the oldest one is deleted, leaving 30
