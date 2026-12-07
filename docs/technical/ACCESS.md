# Company access foundation

The user approved shared PostgreSQL tables, Django sessions and company-scoped roles on 4 December 2026.

## Scope

This increment covers sign-in, sign-out, active company selection, membership-derived workspace access and initial company provisioning. The identity lives in accounts. Companies, memberships and role grants live in tenants. A user may have multiple company memberships and multiple roles per membership.

Company administrator grants company, operations and fleet workspace access. Dispatcher grants operations workspace access. Fleet manager grants fleet workspace access. All three roles may read their active company's name and identifier. Later business actions need separately specified permissions. Platform staff flags do not grant company membership or bypass these checks.

The endpoint schemas are documented in [OpenAPI](openapi.json).

## Browser contract

Next.js forwards /api/ requests to Django. Business authorization stays in Django. The development origin is http://127.0.0.1:3000. Production requires HTTPS, an explicit allowed-host list and trusted frontend origin. The backend origin is server configuration and is fixed when Next.js builds its rewrites.

GET /api/v1/auth/csrf/ supplies the CSRF token in a private response. POST /api/v1/auth/login/ requires the CSRF token even before authentication. Django rotates the session on sign-in. Sessions expire after eight hours and use HttpOnly, SameSite=Lax cookies, with Secure enabled outside explicit debug mode.

GET /api/v1/auth/session/ returns the username, active memberships, role names, permitted workspaces and current membership identifier. POST /api/v1/auth/company/ validates membership_id against the authenticated user's active memberships before selecting it and rotating the session key. POST /api/v1/auth/logout/ flushes the session.

GET /api/v1/company/ returns only the active company's identifier and name. GET /api/v1/workspaces/{workspace}/ checks the corresponding workspace permission. Membership and company activation and role grants are reloaded for every request. Revocation therefore applies on the next request. Company selection affects the browser session across tabs. The frontend reloads on a switch or logout and rechecks access on window focus.

Errors use HTTP 400 for invalid input, 401 for missing or invalid authentication, 403 for CSRF or missing permissions, 404 for unavailable membership/workspace, and 429 with Retry-After for rate limiting. Serializer validation errors use field keys. Private responses use Cache-Control no-store. Frontend navigation never provides authorization.

## Abuse controls and audit

PostgreSQL login buckets serialize updates with row locks. A username receives ten attempts per fifteen-minute window, and the direct peer address receives sixty. Keys are HMAC digests. Login success does not clear the attempt counter. The deployed proxy must supply a trustworthy client identity before relying on per-address limits across multiple upstream peers. Passwords, raw IP addresses and submitted login names are excluded from audit events.

Successful sign-in, sign-out, company selection and company bootstrap create access events. Clean expired login buckets and expired sessions regularly with the provided maintenance command. Account recovery currently uses operator-assisted Django password management. A public recovery flow and account/role administration screens need their own implementation.

## Verification and recovery

Use a new PostgreSQL test database for migrations and isolation tests. Check login CSRF, session revocation, role changes, foreign membership selection, platform privilege separation, duplicate role constraints, login limits and bootstrap rollback. Exercise both themes, keyboard form submission, forbidden workspace URLs and company switching in the browser.

Apply initial migrations to a dedicated development database before provisioning the first administrator. For a migration failure, investigate and fix forward. Preserve any database with user data. The current foundation previously created no application tables.
