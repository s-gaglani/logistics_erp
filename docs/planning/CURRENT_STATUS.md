# Current status

## Access and company administration

The approved access foundation is implemented on develop. Django owns session sign-in, sign-out, company selection and permissions. Company administrator, dispatcher and fleet manager roles determine authorized workspace access. Users can belong to multiple companies and hold multiple roles.

The responsive Next.js interface provides sign-in, company switching, authorized workspace navigation and permission feedback using restrained light and dark themes. The company workspace supports company-name editing, paginated user search, new-user creation, role assignment and company-access suspension/restoration.

Initial migrations add users, companies, memberships, roles, login rate limits and access events. The bootstrap_company command provisions a new company and its first administrator through a hidden password prompt. The health endpoint remains available at /health/.

## Verification on 7 December 2026

- PASS â€” Django system checks, migration drift check, fresh PostgreSQL migrations and 37 backend tests, including concurrent administrator revocation.
- PASS â€” Ruff lint and formatting, frontend Biome lint, TypeScript and the Next.js production build.
- PASS â€” Three Playwright browser cases covering keyboard sign-in, company switching, forbidden workspace access, theme persistence, 360px layout, logout, company-name editing, user creation, role updates, suspension and unsaved-change confirmation.
- PASS â€” OpenAPI JSON and response reference checks, git diff whitespace check and a limited source scan for private keys and common GitHub/AWS credentials.
- GitHub Actions runs the repository checks on develop pushes and pull requests using isolated PostgreSQL and Chromium.
- NOT RUN â€” Production deployment and staging verification. Hosting and production proxy configuration remain pending.

## Operating choices and limitations

The initial sign-in uses usernames and eight-hour Django sessions. Password recovery currently uses operator-assisted Django commands. Existing-account invitations, branch management and operational workflows remain future increments. New-user creation currently uses administrator-set initial passwords. Proxy client identity must be configured before relying on address-based throttling in production.

Setup and provisioning commands are in README.md. The approved access model and endpoint contract are in docs/technical/ACCESS.md and docs/technical/openapi.json.

## Next milestone

Define the booking and dispatch workflow, then implement customer, fleet and shipment features in reviewable increments. Confirm trip/shipment relationships, assignment rules and delivery evidence before implementing those business transitions.
## Administration controls

Company administrators receive company.update and members.manage permissions. Each mutation checks the expected company and record version. Company row locks serialize administration changes and permissions are checked again after acquiring the lock. The last active administrator is protected. Audit events record affected identifiers and relevant before/after values.

Two additive migrations add version counters and audit metadata. Existing memberships and companies start at version zero. Run migrations before using the new administration UI.
