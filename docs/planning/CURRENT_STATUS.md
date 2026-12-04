# Current status

## Phase 0

- Local repository foundation and separate backend and frontend applications.
- Django health endpoint checks PostgreSQL and returns a minimal readiness response. The Next.js foundation page shows the result and supports system, light and dark modes.
- Dependency manifests, local setup, verification commands and readiness tests are part of the foundation.

## Verified locally

- Django system check, Ruff lint and format, and two Django health tests.
- Biome lint, TypeScript and Next.js production build. npm reported zero vulnerabilities.
- Isolated PostgreSQL 18 and browser smoke checks verified service availability, outage reporting, theme persistence, reduced motion and a 320px layout.

## Next milestone

Approve tenancy, authentication and the role model before introducing user or business tables. Confirm the road-transport pilot workflow before implementing booking, assignment and delivery. See [foundation decisions](DECISIONS.md) and the [pilot proposal](../product/PILOT.md).
