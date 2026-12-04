# Road-transport pilot proposal

Confirm the initial road-transport operator and walk through a real shipment. The proposed flow is booking, order confirmation, shipment creation, vehicle and driver assignment, dispatch, and manual delivery or exception recording.

The first internal screens would cover company administration, dispatch and basic fleet records, with customer records for booking. Define each business entity's lifecycle, permissions, prerequisites and audit events before implementing it. Workspace visibility helps users navigate. Django must authorize each action on the applicable record.

## Pilot decisions needed

- Confirm how multiple shipments and stops are grouped into a trip, when a shipment may be split, and whether subcontracted resources are in scope.
- Confirm how dispatchers handle reassignment, cancellation, delay and failed delivery, including who may confirm delivery and what evidence is required.
- Confirm the allowed assignment overlaps, whether capacity and document checks are required, and the pilot's branch boundaries.

## Proposed acceptance

A dispatcher can complete the manual flow and record common exceptions. PostgreSQL tests cover competing assignments. API tests cover role restrictions and direct cross-tenant requests. An audit trail identifies the actor and records key transitions. Use synthetic test data.

Live tracking, maps, portals, invoicing and warehousing follow product discovery. API keys and free-tier providers are needed only if the approved work calls for an external service.
