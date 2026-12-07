# Foundation decisions

## Confirmed project requirements

- Django and Django REST Framework own the backend. Next.js with strict TypeScript owns the web interface. PostgreSQL is the database.
- The backend is a modular monolith. Frontend and backend live in the same repository as separate applications.
- The frontend must support responsive layouts, light and dark themes and accessible motion and loading feedback.
- Prefer free tooling and services. The development foundation runs locally without API keys.

## Implementation choices for local development

Python 3.13, Django 5.2 LTS, DRF 3.17, Node.js 24, Next.js 16 and PostgreSQL 18 provide the initial development baseline. Use uv and npm lockfiles for reproducible installs. Begin with native CSS for tokens, themes and motion.

## Approved access architecture

The user approved shared PostgreSQL tables with company-scoped membership and roles, Django sessions and separate platform privileges on 4 December 2026. Initial roles are company administrator, dispatcher and fleet manager. Multiple roles may be assigned within a company membership.

See [the access contract](../technical/ACCESS.md) for implementation choices, endpoint behavior, security controls and limitations.

## Pending approval

| Decision | Proposal to evaluate |
| --- | --- |
| Pilot workflow | Confirm the trip and shipment relationship, allocation and exception rules, and minimum proof of delivery. |
| External services | Evaluate free options only when maps, GPS, email or hosting are in scope. Review quotas, terms and data handling before choosing a provider. |

## Operational directory implementation choices - 7 December 2026

The next development increment adds company-scoped customer, vehicle and driver master records using the existing approved access architecture. Dispatchers manage customers and read fleet records; fleet managers manage vehicles/drivers; company administrators manage all three. Driver records are independent of login accounts.

Identifiers are operator-assigned and unique within each company/directory, including archived records. Archive/restore replaces hard deletion. Version checks and the existing company lock protect edits. Contact values are excluded from audit metadata. These are directory implementation choices, not approval of dispatch, licensing, capacity or finance rules. See [the directory contract](../technical/DIRECTORIES.md).
