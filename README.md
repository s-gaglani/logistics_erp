# Logistics ERP

The foundation runs locally with Django REST Framework, PostgreSQL and Next.js. The frontend displays live connectivity to the Django API and database. Local development uses no hosted services or API keys.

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

Run the Django commands in `backend` with the same environment as the server. Django's health tests mock the database connection. The running site's health panel checks the live connection.

```powershell
uv run --locked ruff check .
uv run --locked ruff format --check .
uv run --locked python manage.py check
uv run --locked python manage.py test
```

Run the frontend commands in `frontend`.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

See [the pilot scope](docs/product/PILOT.md), [foundation architecture](docs/technical/ARCHITECTURE.md), [decisions](docs/planning/DECISIONS.md), and [current status](docs/planning/CURRENT_STATUS.md).
