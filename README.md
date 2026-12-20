# TaniPertiwi-Plant-Repository

## Local setup

The app uses one PostgreSQL database. Flyway creates the `plant_data` and `contributions` schemas on startup. On the first run, the app imports `data/plants.json` and `data/EcoCrop_DB.csv` once; the source files remain available as migration inputs and are no longer updated by the editor.

Start PostgreSQL with `docker compose up -d postgres`. The local defaults are database `tani_pertiwi`, user `myuser`, and password `secret`. Override them with `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD` when needed.

## Run the whole application with Docker

Install Docker Desktop (or Docker Engine with the Compose plugin), then open a terminal in this repository and run:

```sh
docker compose up --build
```

Compose builds the application image, starts PostgreSQL, waits for the database health check, and then starts the Spring Boot app. The first build can take a few minutes because Gradle downloads the project's dependencies. When startup finishes, open <http://localhost:8080>.

To stop the containers, press `Ctrl+C`, then run `docker compose down`. The database container is kept between stops. To also remove its stored database data and start fresh, run `docker compose down -v` (this deletes the database volume).

The application supports Google sign-in. To use sign-in, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and optionally `TANI_ADMIN_EMAILS` in your shell or a `.env` file beside `compose.yaml` before running Compose. Configure Google's redirect URI as `http://localhost:8080/login/oauth2/code/google`. Without OAuth credentials, Docker can still build and start the service, but signing in will not work.

Useful commands:

```sh
docker compose ps                 # show running containers
docker compose logs -f app        # follow application logs
docker compose logs -f postgres   # follow database logs
```

## Google sign-in

Create a Google OAuth client with this redirect URI:

```text
http://localhost:8080/login/oauth2/code/google
```

Configure these environment variables before starting the app:

```text
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_CLIENT_SCOPE=openid,email,profile
TANI_ADMIN_EMAILS=admin@example.com
```

Every Google account can submit corrections from the catalog and follow them at `/me`. Only verified allowlisted administrators can access `/admin`. An independent reviewer must claim the submission, inspect the current field comparison and evidence, and approve that preview. Configure at least two independent verified administrator accounts before accepting an administrator's own submissions or selective reverts. Self-review is always denied.

## Contributions and history

The editor sends explicit field operations against a numbered base. Omitted fields survive. Changes to scientific values, care and images require a source with a locator and context. Use “Tambah sumber” to attach more references and select the fields each one supports. A reviewer must verify the applied claims. If another correction lands first, reload the comparison before deciding. Conflicting values require author action. A revision never overwrites a later independent correction. Rejection, withdrawal and discussion stay private. Drafts use tab-local session storage scoped to the account.

For a JSON client, fetch `/api/session` and send its CSRF token as `X-XSRF-TOKEN` with the session cookie. Use a unique `Idempotency-Key` on every command and reuse it only for an identical retry. POST to `/api/contributions` with kind, title, description, operations and references. UPDATE also needs plantId and baseVersion. Use the latest attempt and sequence from the detail response on workflow commands. The assigned admin obtains a 15-minute approval token from `/api/admin/contributions/{id}/diff`. An expired or stale comparison must be reviewed again.

The public catalog includes contributor counts and links to `/api/plants/by-id/{pid}/revisions`. Public downloads remain at `/api/plant-database/export.json` and `/api/plant-database/export.csv.zip` (plants.csv and ecocrop.csv). Private administrator exports at `/api/admin/contributions/export.json` and `/api/admin/contributions/export.csv` include identities, attempts and discussions. Never distribute them with a public dataset.

## Upgrade and verification

Read [the migration, recovery and verification notes](docs/contributions.md) before upgrading. V2 runs after V1. On startup the importer and baseline reconciliation share an advisory lock and transaction. Existing plants begin history at their actual version. Legacy decisions do not create invented revisions. Unknown owners and targets remain quarantined.

Use JDK 21 with Docker for `./gradlew clean test`. Tests start PostgreSQL 17 through Testcontainers. Without Docker, point `TEST_PG_BIN` at a local PostgreSQL 17 bin directory containing initdb and pg_ctl. The test process creates and removes its own password-protected cluster. Test identities and imports are synthetic. To include the Firefox walkthrough set `GECKODRIVER` to the absolute path of Mozilla's driver and install Firefox and Python 3. To repeat the complete walkthrough at 360 CSS pixels, install Python `websocket-client==1.8.0` and set `FIREFOX_MOBILE=1` before running the tests. The release check generates an unpublished synthetic compatibility sample under `build/compatibility/`. It never writes Android assets.
