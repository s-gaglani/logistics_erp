# Current status

## Access foundation

The approved access foundation is implemented on develop. Django owns session sign-in, sign-out, company selection and permissions. Company administrator, dispatcher and fleet manager roles determine authorized workspace access. Users can belong to multiple companies and hold multiple roles.

The responsive Next.js interface provides sign-in, company switching, authorized workspace navigation and permission feedback using restrained light and dark themes. Workspace landing screens are ready for subsequent business features.

Initial migrations add users, companies, memberships, roles, login rate limits and access events. The bootstrap_company command provisions a new company and its first administrator through a hidden password prompt. The health endpoint remains available at /health/.

## Verification on 7 December 2026

- PASS — Django system checks, migration drift check, fresh PostgreSQL migrations and 24 backend tests.
- PASS — Ruff lint and formatting, frontend Biome lint, TypeScript and the Next.js production build.
- PASS — Two Playwright browser cases covering keyboard sign-in, company switching, forbidden workspace access, theme persistence, 360px layout and logout.
- PASS — OpenAPI JSON and response reference checks, git diff whitespace check and a limited source scan for private keys and common GitHub/AWS credentials.
- GitHub Actions runs the repository checks on develop pushes and pull requests using isolated PostgreSQL and Chromium.
- NOT RUN — Production deployment and staging verification. Hosting and production proxy configuration remain pending.

## Operating choices and limitations

The initial sign-in uses usernames and eight-hour Django sessions. Password recovery currently uses operator-assisted Django commands. Account/role management screens, company/branch CRUD and operational workflows remain future increments. Proxy client identity must be configured before relying on address-based throttling in production.

Setup and provisioning commands are in README.md. The approved access model and endpoint contract are in docs/technical/ACCESS.md and docs/technical/openapi.json.

## Next milestone

Build company and user administration on the access foundation, then implement the approved booking and dispatch workflow. Confirm trip/shipment relationships, assignment rules and delivery evidence before implementing those business transitions.