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

Every authenticated Google account can submit a plant contribution. Only verified emails listed in `TANI_ADMIN_EMAILS` can open `/admin` and approve or reject contributions. Published plant records change only when an administrator approves a proposal. Proposals store a full record snapshot and the plant version they were based on; stale proposals require an explicit administrator approval against the current version.

Plant data exports are available at `/api/plant-database/export.json` and `/api/plant-database/export.csv.zip`. The latter contains `plants.csv` and `ecocrop.csv`. Administrators can export contribution history from the review page as JSON or CSV.
