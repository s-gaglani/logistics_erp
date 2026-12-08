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

## Booking API implementation - 8 December 2026

The user authorized starting the booking and shipment confirmation slice. A draft order captures one consignment. Confirmation freezes the booking details and creates one shipment. Existing company administrator and dispatcher roles receive explicit booking permissions. The user selected the draft workflow from page 21 of the UI visual spec. Only the customer is required to save a draft. Both addresses and all cargo fields are required to confirm it. Allocation, pickup and delivery rules await approval. See the [booking API contract](../technical/BOOKINGS.md).

## Pending approval

| Decision | Proposal to evaluate |
| --- | --- |
| Pilot workflow | Review the [road-transport pilot proposal](../product/PILOT.md) with the operator and approve trip grouping, allocation, exception handling and delivery evidence before implementing those stages. |
| External services | Evaluate free options only when maps, GPS, email or hosting are in scope. Review quotas, terms and data handling before choosing a provider. |

## Operational directory implementation choices - 7 December 2026

The next development increment adds company-scoped customer, vehicle and driver master records using the existing approved access architecture. Dispatchers manage customers and read fleet records; fleet managers manage vehicles/drivers; company administrators manage all three. Driver records are independent of login accounts.

Identifiers are operator-assigned and unique within each company/directory, including archived records. Archive/restore replaces hard deletion. Version checks and the existing company lock protect edits. Contact values are excluded from audit metadata. These are directory implementation choices, not approval of dispatch, licensing, capacity or finance rules. See [the directory contract](../technical/DIRECTORIES.md).

## Interface redesign implementation choices - 7 December 2026

The existing screens were redesigned from the concept images in the product reference document without new dependencies or services. One persistent client shell in the root layout owns the Django session and the header and sidebar. Workspace navigation shows only what backend membership grants; Django still authorizes every request. Launcher and directory summaries use counts from the existing company-scoped list endpoints, and a count that fails to load is omitted rather than estimated. Native CSS tokens, CSS Modules and inline SVG icons implement the design system. See [the interface design system](../design/UI_SYSTEM.md).

This is a presentation change. It adds no workspace, permission, business rule or API. Tailwind/shadcn, Motion and TanStack Query from the proposal list remain unadopted.
