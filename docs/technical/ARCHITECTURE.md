# Foundation architecture

Django and Django REST Framework own business rules and API authorization. Next.js App Router with strict TypeScript renders the frontend. PostgreSQL is the database. The two applications share this repository. Add Django apps and frontend features when their approved scope warrants them.

## Implemented connectivity

GET /health/ checks PostgreSQL with SELECT 1, returning HTTP 200 when available and HTTP 503 on connection failure. Next.js forwards /api/ to Django using a server-configured origin. Authenticated responses bypass browser caches. See [the access contract](ACCESS.md).

Business APIs use the versioned /api/v1/ prefix. Contracts are documented in [OpenAPI](openapi.json), [ACCESS.md](ACCESS.md), [DIRECTORIES.md](DIRECTORIES.md) and [BOOKINGS.md](BOOKINGS.md). The customer, fleet and driver modules own their records and expose explicit services; shared directory mechanics live in backend/common/directories/.

## UI foundation

The responsive shell uses semantic CSS color tokens and a native theme control in the account menu. Theme follows the system by default and persists when the user picks light or dark. The theme script restores the preference before rendering. One persistent client shell owns the Django session and the header and sidebar, so navigation between workspaces keeps the chrome mounted. Skeletons match the final layout, and CSS honors reduced-motion preferences. Workspace navigation follows backend membership and permissions. See [the interface design system](../design/UI_SYSTEM.md).

## Verification strategy

Use the README commands for local checks. Add PostgreSQL-backed integration and concurrency tests when introducing database behavior. Test sign-in, workspace access and the approved pilot path in the browser as those features arrive. GitHub Actions verifies develop with a dedicated PostgreSQL service and Playwright browser tests.
