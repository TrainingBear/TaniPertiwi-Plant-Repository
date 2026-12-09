# TaniPertiwi-Plant-Repository

## Local setup

The app uses one PostgreSQL database. Flyway creates the `plant_data` and `contributions` schemas on startup. On the first run, the app imports `data/plants.json` and `data/EcoCrop_DB.csv` once; the source files remain available as migration inputs and are no longer updated by the editor.

Start PostgreSQL with `docker compose up -d postgres`. The local defaults are database `tani_pertiwi`, user `myuser`, and password `secret`. Override them with `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD` when needed.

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
