# Foundation decisions

## Confirmed project requirements

- Django and Django REST Framework own the backend. Next.js with strict TypeScript owns the web interface. PostgreSQL is the database.
- The backend is a modular monolith. Frontend and backend live in the same repository as separate applications.
- The frontend must support responsive layouts, light and dark themes and accessible motion and loading feedback.
- Prefer free tooling and services. The development foundation runs locally without API keys.

## Implementation choices for local development

Python 3.13, Django 5.2 LTS, DRF 3.17, Node.js 24, Next.js 16 and PostgreSQL 18 provide the initial development baseline. Use uv and npm lockfiles for reproducible installs. Begin with native CSS for tokens, themes and motion.

## Pending approval

| Decision | Proposal to evaluate |
| --- | --- |
| Tenant isolation | Shared schema with tenant-owned rows, membership-derived tenant context and explicit tenant-scoped constraints and authorization. Check for contractual isolation requirements before approval. |
| Authentication | For the browser pilot, evaluate same-origin Django sessions with CSRF protection, secure cookies, expiry and revocation. Confirm deployment topology, account recovery and external users before implementing sign-in. |
| Authorization | Deny by default. Resolve authorized workspaces from verified memberships and roles. Distinguish tenant privileges, external object access and platform privileges. Define the initial role and action matrix with the pilot. |
| Pilot workflow | Confirm the trip and shipment relationship, allocation and exception rules, and minimum proof of delivery. |
| External services | Evaluate free options only when maps, GPS, email or hosting are in scope. Review quotas, terms and data handling before choosing a provider. |
