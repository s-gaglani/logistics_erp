# Current status

## Implemented on develop

Django owns session sign-in, company selection, company-scoped permissions and operational directory APIs. The frontend provides a persistent application shell, restrained light/dark/system themes, responsive layouts and permission-aware navigation.

- Access: username sign-in, eight-hour sessions, active membership verification, company switching and separate platform privileges.
- Company administration: company-name editing, paginated user search, new-user creation, role assignment, access suspension/restoration, last-administrator protection and audit events.
- Operational directories: customers, vehicles and drivers with create/edit, search, twenty-row pagination, active/archived filters and archive/restore. Dispatchers manage customers and read fleet records; fleet managers manage vehicles/drivers; administrators manage all three.
- Data protection: company-derived ownership, CSRF, scoped object lookups, case-insensitive company-specific identifiers, optimistic versions, serialized writes and audit metadata without contact values.
- Forms: inline validation, submission guards, pending/error/empty states, unsaved-change confirmation and conflict feedback.

### Booking and shipment API

Draft booking creation, editing, confirmation and cancellation are available to company administrators and dispatchers through Django. Confirmation freezes the order details and creates one awaiting-dispatch shipment. The [booking API contract](../technical/BOOKINGS.md) covers company scope, idempotent confirmation and migrations. The API accepts customer-only drafts and reports missing address and cargo fields at confirmation. The Operations workspace now provides booking list, new draft, edit and detail screens, including permission checks, conflict recovery and the resulting shipment. The UI uses full booking UUIDs for reference search and reads route details from the detail endpoint.

#### Booking frontend verification

Frontend lint, TypeScript and the Next.js production build passed. All 20 Playwright tests passed in Chrome against isolated PostgreSQL 18 and Django. Booking cases covered a customer-only draft, missing confirmation fields, two-tab edit conflicts, retry after a lost confirmation response, cancellation, search, request failure recovery and denied direct access. Visual review covered the desktop form and the confirmed shipment detail at 360 px in dark mode. Staging and other browsers remain unverified.

#### Customer-only draft verification

Ruff lint and format, Django system checks, migration drift checks and all 80 Django tests passed on isolated PostgreSQL 18. Applying orders.0002 to the previous schema preserved a synthetic confirmed booking and its shipment.

#### Initial booking API verification on 8 December 2026

- PASS — Ruff lint and format, Django system check, migration drift, both additive migrations and all 78 Django tests on isolated PostgreSQL 18.
- PASS — Frontend lint, TypeScript, production build and all 17 existing Chrome Playwright tests against the isolated database.
- PASS — OpenAPI references, six Django actions, eight serializer schemas, documentation links and `git diff --check`. A limited credential-pattern scan found no matches.
- NOT RUN — Booking-screen browser tests and staging verification. The booking interface awaits implementation.

### Interface redesign

A presentation-only redesign of the existing screens, based on the concept images in the product reference document. No backend, API, permission or dependency changes. See [the interface design system](../design/UI_SYSTEM.md).

- Persistent shell: one client component in the root layout owns the session, top bar (breadcrumb, company selector, account menu with theme and sign-out) and a workspace sidebar that becomes a drawer on mobile. Navigation between workspaces keeps the chrome mounted.
- Sign-in: split composition with truthful access notes, stronger typography and the theme control.
- Workspace launcher: permission-aware cards with icons, descriptions, company context, real active-record counts and deep links to a directory.
- Company administration and directories: one design language with summary tiles from real counts, tab strip, filter bar, readable tables with text-and-icon status badges, grouped forms, role cards that describe each role, "Unsaved changes" indicator, layout-matched skeletons, empty, error and read-only states.
- Unsaved-change protection now also covers sidebar links, the brand, the breadcrumb and sign-out, in addition to company switching and cancel actions.
- Corrupted arrow and ellipsis glyphs are replaced by inline SVG icons and valid UTF-8 text.

## Verification on 7 December 2026

Run against an isolated PostgreSQL 18 cluster on a separate port with synthetic data, using a production build. The user's own database was not touched.

- PASS - Biome lint (38 frontend files), TypeScript and Next.js production build.
- PASS - 17 Playwright cases in installed Chrome: the 8 existing cases (adjusted only where the UI intentionally moved: theme and sign-out are in the account menu, "All workspaces" is a guarded sidebar link) and 9 new navigation cases covering real counts against the API, permission-aware cards, persistent shell, section deep links, unsaved-change guards on navigation and sign-out, account-menu focus return, the mobile drawer, keyboard focus rings on cards, theme luminance with reduced motion, and the loading skeleton.
- PASS - 78 text and non-text contrast pairs (39 per theme) meet WCAG 2.2 AA, computed from the token values.
- PASS - Visual review of desktop (1440 x 900) and mobile (390 x 844) in light and dark for sign-in, launcher, company administration with its form, customer directory with inline validation, account menu and mobile drawer, plus skeleton, sign-in error, read-only, empty and load-error states. A horizontal page overflow found on narrow screens (screen-reader text escaping a table's scroll clip) was fixed and is covered by the existing 360 px overflow assertions. Screenshots stay local in the ignored .local-checks folder.
- PASS - Backend gates unchanged and re-run: Ruff lint and format (70 files), Django system check, migration drift check, 69 backend tests.
- PASS - npm audit: zero vulnerabilities. No dependency or lockfile changes. Limited credential-pattern scan of changed files: no matches. git diff --check.
- NOT RUN - Python dependency vulnerability audit: no dedicated scanner is installed; backend dependencies were unchanged.
- NOT RUN - Assistive-technology testing with a screen reader, and browsers other than Chrome. Accessibility is verified through semantic structure, keyboard tests, focus-ring checks and contrast computation only.
- NOT RUN - Production deployment and staging verification. Hosting, proxy configuration and release authorization remain pending.
- GitHub Actions runs backend, frontend and all 17 browser cases on develop pushes and pull requests.

## Files and rollout

Frontend only. New: frontend/src/components/ (shared primitives and icons), frontend/src/features/access/ (shell, chrome, sign-in, launcher, workspace view, skeletons), frontend/src/features/directories/kinds.ts, frontend/src/app/loading.tsx, frontend/tests/helpers.ts and navigation.spec.ts, docs/design/UI_SYSTEM.md. Replaced: access-portal.tsx and access.module.css. Restyled: globals, theme picker, company administration and directory screens.

Deploy the frontend build; no migration or Django change is involved. Roll back by redeploying the previous frontend build. The API contract is unchanged, so no coordination is needed.

Earlier backend files are unchanged: backend/apps/customers/, fleet/ and drivers/, backend/common/directories/ and backend/tests/test_directories.py. Field, permission and audit behavior is in [DIRECTORIES.md](../technical/DIRECTORIES.md) and [OpenAPI](../technical/openapi.json); session and administration behavior is in [ACCESS.md](../technical/ACCESS.md).

## Operating limitations

No paid services, API keys or new dependencies were introduced. New accounts still use administrator-set initial passwords; existing-account invitations and self-service recovery remain pending. Driver directory records do not create login accounts.

Launcher and directory summary tiles show active-record counts only; they are not operational KPIs. Shipment, trip, delivery, tracking and financial metrics remain future work. The sign-in form uses the browser's required-field validation rather than the inline messages used elsewhere. On narrow screens the directory tables hide contact and update-time columns. The browser suite is bound by Django's login limit of 10 sign-ins per user per 15 minutes (see README).

Directory activation is not vehicle compliance or driver licensing verification. Capacity, documents/expiry, customer addresses, branch boundaries and allocation rules remain future increments. Booking and shipment confirmation are available through the API. Trip planning, dispatch, delivery and financial lifecycles are future increments.

## Next milestone

The [road-transport pilot proposal](../product/PILOT.md) defines the manual booking-to-delivery workflow for operator review. Pilot grouping, allocation, exception handling and delivery evidence await approval. The first slice adds the order and shipment confirmation API. The booking screens now use the API. Trip allocation, pickup and delivery follow approval of the remaining pilot rules. Accounting, live tracking and portals remain later milestones. For future workspaces, follow the "Adding a workspace" steps in the design system document.
