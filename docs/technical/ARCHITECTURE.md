# Foundation architecture

Django and Django REST Framework own business rules and API authorization. Next.js App Router with strict TypeScript renders the frontend. PostgreSQL is the database. The two applications share this repository. Add Django apps and frontend features when their approved scope warrants them.

## Implemented connectivity

Next.js reads the Django origin from server-side configuration and fetches `GET /health/` per request. It uses a bounded timeout and bypasses caching. Django checks PostgreSQL with `SELECT 1`. HTTP 200 with `{"database":"available"}` means the query succeeded. HTTP 503 with `{"database":"unavailable"}` means Django responded and the database check failed. The endpoint carries no business or tenant data. DRF defaults to authenticated access for future endpoints.

Business APIs will have a versioned contract, with `/api/v1/` as the proposed prefix. Define the OpenAPI, error and authorization conventions with the first business API.

## UI foundation

The responsive shell uses semantic CSS color tokens and a native theme control. Theme follows the system by default and persists when the user picks light or dark. The theme script restores the preference before rendering. The status panel shows a loading state while the server checks connectivity. CSS honors reduced-motion preferences. Shared workspace navigation and cache scope depend on the approved identity and access model.

## Verification strategy

Use the README commands for local checks. Add PostgreSQL-backed integration and concurrency tests when introducing database behavior. Test sign-in, workspace access and the approved pilot path in the browser as those features arrive. Choose hosted CI when a repository host is selected.
