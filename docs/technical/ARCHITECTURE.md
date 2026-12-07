# Foundation architecture

Django and Django REST Framework own business rules and API authorization. Next.js App Router with strict TypeScript renders the frontend. PostgreSQL is the database. The two applications share this repository. Add Django apps and frontend features when their approved scope warrants them.

## Implemented connectivity

GET /health/ checks PostgreSQL with SELECT 1, returning HTTP 200 when available and HTTP 503 on connection failure. Next.js forwards /api/ to Django using a server-configured origin. Authenticated responses bypass browser caches. See [the access contract](ACCESS.md).

Business APIs use the versioned /api/v1/ prefix. Contracts are documented in OpenAPI, ACCESS.md and DIRECTORIES.md. The customer, fleet and driver modules own their records and expose explicit services; shared directory mechanics live in backend/common/directories/.

## UI foundation

The responsive shell uses semantic CSS color tokens and a native theme control. Theme follows the system by default and persists when the user picks light or dark. The theme script restores the preference before rendering. The access screen shows pending states while checking the session or changing company. CSS honors reduced-motion preferences. Workspace navigation follows backend membership and permissions.

## Verification strategy

Use the README commands for local checks. Add PostgreSQL-backed integration and concurrency tests when introducing database behavior. Test sign-in, workspace access and the approved pilot path in the browser as those features arrive. GitHub Actions verifies develop with a dedicated PostgreSQL service and Playwright browser tests.
