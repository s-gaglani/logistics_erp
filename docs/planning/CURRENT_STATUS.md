# Current status

## Implemented on develop

Django owns session sign-in, company selection, company-scoped permissions and operational directory APIs. The frontend provides restrained light/dark/system themes, responsive layouts and permission-aware navigation.

- Access: username sign-in, eight-hour sessions, active membership verification, company switching and separate platform privileges.
- Company administration: company-name editing, paginated user search, new-user creation, role assignment, access suspension/restoration, last-administrator protection and audit events.
- Operational directories: customers, vehicles and drivers with create/edit, search, twenty-row pagination, active/archived filters and archive/restore. Dispatchers manage customers and read fleet records; fleet managers manage vehicles/drivers; administrators manage all three.
- Data protection: company-derived ownership, CSRF, scoped object lookups, case-insensitive company-specific identifiers, optimistic versions, serialized writes and audit metadata without contact values.
- Forms: inline validation, submission guards, pending/error/empty states, unsaved-change confirmation and conflict feedback.

## Verification on 7 December 2026

- PASS - Django system check, migration drift check and fresh PostgreSQL migrations.
- PASS - 69 backend tests, including role/tenant isolation, identifier constraints, rollback, concurrent directory edits/creation and administrator revocation.
- PASS - Ruff lint and formatting (70 Python files), Biome lint (18 frontend files), TypeScript and Next.js production build.
- PASS - Eight Playwright cases across local runs: access in both themes; company administration; customer, vehicle and driver create/archive/restore; dispatcher read-only fleet and unsaved company switching; failure recovery and stale-edit preservation. The last test passed in a targeted rerun after scoping its assertion away from Next.js's route announcer.
- PASS - 18 light/dark text and control contrast pairs meet their applicable WCAG AA thresholds.
- PASS - OpenAPI local references, preservation of prior API contracts, and git diff whitespace checks.
- PASS - npm audit: zero reported vulnerabilities. Limited credential-pattern scan: no matches.
- NOT RUN - Python dependency vulnerability audit: no dedicated scanner is installed; backend dependencies were unchanged.
- NOT RUN - Production deployment and staging verification. Hosting, proxy configuration and release authorization remain pending.
- GitHub Actions runs backend, frontend and all eight browser cases on develop pushes and pull requests.

## Files and rollout

New Django apps: backend/apps/customers/, backend/apps/fleet/, backend/apps/drivers/. Shared directory mechanics: backend/common/directories/. API regression and concurrency coverage: backend/tests/test_directories.py.

Frontend directory screens: frontend/src/features/directories/, integrated into the existing access portal. Browser coverage: frontend/tests/directories.spec.ts.

Three additive migrations create directory tables and depend on the current tenant migration. Apply migrations before serving these screens. Existing company and access data is retained. For application rollback, retain populated tables; use forward recovery for migration problems rather than deleting data.

The directory fields, permissions, API behavior, audit scope and recovery are documented in [DIRECTORIES.md](../technical/DIRECTORIES.md) and [OpenAPI](../technical/openapi.json). Existing session and administration behavior is documented in [ACCESS.md](../technical/ACCESS.md).

## Operating limitations

No paid services, API keys or new dependencies were introduced. New accounts still use administrator-set initial passwords; existing-account invitations and self-service recovery remain pending. Driver directory records do not create login accounts.

Directory activation is not vehicle compliance or driver licensing verification. Capacity, documents/expiry, customer addresses, branch boundaries and allocation rules remain future increments. No booking, trip, shipment, delivery or financial lifecycle is implemented.

## Next milestone

Define the booking and dispatch workflow before implementing transitions: shipment-to-trip relationships, multi-stop/split shipments, allocation overlaps and capacity/document prerequisites, cancellation/reassignment, failed delivery and required proof of delivery. Keep accounting, live tracking and portals out of that increment until their requirements are agreed.
