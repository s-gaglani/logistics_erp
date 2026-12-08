# Logistics ERP

The foundation runs locally with Django REST Framework, PostgreSQL and Next.js. The frontend provides sign-in, company selection and authorized workspace navigation. Local development uses no hosted services or API keys.

## Prerequisites

- Python 3.13 and uv
- Node.js 24 and npm
- A local PostgreSQL 18 database for this project

## Start Django

Use a dedicated local database and role. In an administrative PostgreSQL `psql` session run the following. The password prompt keeps the password out of the SQL command.

```sql
CREATE ROLE logistics_erp LOGIN;
\password logistics_erp
CREATE DATABASE logistics_erp OWNER logistics_erp;
```

In PowerShell, from the project root, set the Django key for the current terminal and enter the password for the local role. Keep the credentials local.

```powershell
Set-Location backend
uv sync --locked
$env:DJANGO_SECRET_KEY = (uv run --locked python -c "import secrets; print(secrets.token_urlsafe(48))")
$env:LOGISTICS_DB_PASSWORD = ([System.Net.NetworkCredential]::new('', (Read-Host 'Local database password' -AsSecureString))).Password
$env:DJANGO_DEBUG = "1"
uv run --locked python manage.py migrate
uv run --locked python manage.py bootstrap_company --company "Your company" --slug your-company --username administrator
uv run --locked python manage.py runserver 127.0.0.1:8000
```

The database defaults are `logistics_erp` for database and role, and `127.0.0.1:5432` for the address. Override the defaults with `LOGISTICS_DB_NAME`, `LOGISTICS_DB_USER`, `LOGISTICS_DB_HOST` or `LOGISTICS_DB_PORT` as needed. Django serves `GET /health/` and returns HTTP 503 if the database is unavailable.

## Start Next.js

From the project root in another terminal, run:

```powershell
Set-Location frontend
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

Open http://127.0.0.1:3000. The server-side frontend uses `http://127.0.0.1:8000` for Django by default. Set `DJANGO_API_ORIGIN` in the frontend process environment if Django uses a different origin.

## Checks

Run the Django commands in `backend` with the same environment as the server. The access tests use a separate PostgreSQL test database. Use a dedicated test role with CREATEDB permission when running tests. Health failure tests mock connection errors.

```powershell
uv run --locked ruff check .
uv run --locked ruff format --check .
uv run --locked python manage.py check
uv run --locked python manage.py makemigrations --check --dry-run
uv run --locked python manage.py test
```

Run the frontend commands in `frontend`.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

See [the pilot scope](docs/product/PILOT.md), [foundation architecture](docs/technical/ARCHITECTURE.md), [interface design system](docs/design/UI_SYSTEM.md), [decisions](docs/planning/DECISIONS.md), and [current status](docs/planning/CURRENT_STATUS.md).

## Browser verification

GitHub Actions runs backend, migration, frontend and Playwright checks on develop pushes and pull requests. The browser fixture requires an isolated database named test_logistics_e2e and a generated E2E_PASSWORD environment variable shared between backend and frontend test processes.

After migrating that test database, run uv run --locked python -m tests.seed_browser from backend. Start Django and Next.js against it, then run npm.cmd run test:e2e from frontend. Install Chromium with npx playwright install chromium, or set E2E_CHANNEL=chrome to use installed Chrome. The browser suite exercises light/dark preferences, keyboard sign-in, narrow layouts, company switching, forbidden URLs, logout, workspace cards with real counts, sidebar and mobile-drawer navigation, unsaved-change prompts and reduced motion. Theme and sign-out are in the account menu at the top right.

Django limits sign-ins to 10 per username per 15 minutes, successful ones included. Tests that are not about signing in reuse one real sign-in per user (`signInReusingSession` in `frontend/tests/helpers.ts`). When you re-run the suite repeatedly against the same isolated database, wait 15 minutes or clear the `accounts_loginbucket` table in that database first. Production cookies require HTTPS. DJANGO_DEBUG=1 enables local HTTP cookies.

## Account operations

Run bootstrap_company once per new company and first administrator. It prompts for a validated password and creates the records atomically. The command reports duplicate usernames and company slugs. Password recovery is currently operator-assisted through Django's changepassword command. Schedule clear_access_expiry to clear expired login buckets and sessions.

### Demo data

After `migrate`, `uv run --locked python manage.py seed_demo_data --company-slug demo-roadways --admin-username demo-admin` creates a "Demo Roadways" sample company: a company administrator, a dispatcher and a fleet manager, 6 customers, 4 vehicles, 4 drivers and 5 bookings covering a customer-only draft, a draft ready to confirm, a confirmed booking with an Awaiting dispatch shipment, a cancelled draft and a booking cancelled after confirmation (its shipment is retained as Cancelled). Records are written through the application services, so versions and audit events are generated normally. All names are fictional and contacts use example.com.

The command prompts privately for the administrator's password only when that account is first created. The dispatcher (`demo-dispatcher`) and fleet manager (`demo-fleet-manager`) get unusable passwords until you set one, for example with Django's changepassword command. No platform or Django superuser privileges are granted. The seed is atomic and safe to rerun: existing records, edits and passwords are left unchanged, and it stops without writing if the company slug or a username already belongs to data it did not create.


Review [the access contract](docs/technical/ACCESS.md) before deployment. Hosting, proxy client identity, automated recovery and existing-account invitations remain future work.

## Company administration

Sign in as a company administrator and open Company administration. You can rename the company, add new users, assign roles and suspend or restore company access. New users receive an initial password set by the administrator. Existing usernames require operator-assisted enrollment until invitations are implemented. The last active administrator is protected against removal.

Run the new migrations with uv run --locked python manage.py migrate before using these screens. See docs/technical/ACCESS.md for API permissions, concurrency behavior and audit details.

## Operational directories

Open Operations and dispatch for customers and fleet reference data, or Fleet for vehicles and drivers. Company administrators can manage all three directories; dispatchers manage customers, and fleet managers manage vehicles and drivers. Search, edit, archive and restore records from these screens. Driver records do not create sign-in accounts.

Apply the three additive directory migrations before using this phase. No API keys or additional dependencies are required. See [the directory contract](docs/technical/DIRECTORIES.md) for permissions, fields, concurrency, limitations and recovery.
