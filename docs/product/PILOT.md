# Road-transport pilot proposal

**Booking and shipment confirmation API implemented.** The visual spec supplies the booking layout. Allocation, pickup and delivery rules await operator review. Walk through a representative shipment with the pilot operator before finalizing allocation, pickup and delivery rules. Use synthetic data for the written walkthrough and verification.

## Scope and proposed operating model

The Operations and dispatch workspace covers manual booking, confirmation, planning, allocation, pickup, delivery and common exceptions. Use one operating branch per company for the pilot, with company-managed vehicles and drivers from the existing directories. Consider subcontracting, multi-branch workflows, live tracking, portals, invoicing and warehousing in later increments.

- A booking starts as a draft order for one customer and one consignment. A dispatcher can save the draft with the customer alone. Complete both addresses, cargo description, quantity and unit before confirmation. Confirming the order creates one shipment in the same transaction and freezes those details for execution. Use an active customer for confirmation. Later customer directory changes leave confirmed shipment details intact.
- Each trip picks up one or more whole shipments at a common pickup point and can serve multiple ordered delivery stops. Each shipment has exactly one delivery stop. Several shipments may share a stop, with a separate outcome for each shipment. A shipment can belong to only one open trip at a time. Confirm the common pickup point explicitly during planning. Split shipments, transfers between vehicles after pickup and partial delivery are outside the proposed pilot.
- Draft orders can be edited or cancelled. After confirmation, corrections to the consignment require cancelling and rebooking before pickup, with the earlier order retained for history.

## Proposed lifecycle

| Record | States and transitions |
| --- | --- |
| Order | Draft → Confirmed or Cancelled. A Confirmed order can be cancelled before pickup after its shipment is removed from the trip. Order confirmation remains a commercial record after pickup. |
| Shipment | Awaiting dispatch → In transit when its trip dispatches. In transit → Delivered on proof of delivery, or Delivery failed when a failed attempt is recorded. Awaiting dispatch → Cancelled when the order is cancelled. Delivery failed → Awaiting dispatch for an explicit retry once custody is resolved and the previous trip is complete. Retry is available only if the whole consignment remains undelivered. |
| Trip | Draft → Allocated after reserving both resources. Allocated → Draft to release the reservation and edit stops or shipments. Draft or Allocated → Cancelled before pickup, releasing resources and making attached shipments available for planning. Allocated → Dispatched on pickup confirmation. Dispatched → Completed once every shipment has an outcome and custody is resolved for any failures. |
| Delivery attempt | Create one pending attempt per shipment at dispatch. Finalize it as Delivered or Failed. An authorized dispatcher may correct a recording error through an audited action before trip completion, retaining the prior evidence. Retry on a later trip creates a new attempt and preserves earlier outcomes. |

Dispatch confirms pickup for every shipment on the trip in one action. The trip needs at least one shipment, complete stop assignments, both resources and a current readiness confirmation. Record a delay as an event on the allocated or dispatched trip, with the reason, actor and time. Before pickup, revise the planned window through the allocation checks. After pickup, keep both resources assigned until trip completion.

## Allocation and readiness

- Reserve exactly one active vehicle and one active driver for the entire planned trip window. Adjacent windows can touch. An overlap for either resource blocks allocation or reassignment within the company. Check both resources atomically and preserve the old allocation if a reassignment fails.
- Require dispatch at or after the reserved start and before the reserved end. A vehicle or driver on an earlier dispatched trip stays busy until that trip is completed, even if its planned window has ended. Later planned reservations remain visible. Attempting to dispatch one while either resource is busy returns a conflict and lets the dispatcher reschedule or reassign.
- At dispatch, recheck that the vehicle and driver are active. Require a recorded dispatcher confirmation that the planned load fits the selected vehicle and the relevant vehicle and driver documents were checked for the trip. Changing resources, the window, stops or cargo invalidates the earlier confirmation. The pilot relies on the operator's existing documents and capacity records for these checks.
- Keep the resource hold if a directory record is archived after dispatch. The existing trip and its delivery records remain accessible for completion. The archived resource is unavailable for a new allocation.

## Delivery, failure and custody

- Authorized staff record delivery against the shipment and its assigned stop after pickup. Capture the recipient's name and the actual handover time, along with the system-recorded actor and timestamp. Require the handover time to fall between pickup and the time of entry. Store evidence with the company-scoped delivery record. Confirm the evidence access and retention rules with the operator before implementation.
- Record a failed attempt with the reason and time. For a failed delivery, require a record of where, to whom and when any undelivered goods were handed back into authorized custody before completing the trip. A later retry uses a new allocation. The prior attempt and handover remain visible in the activity timeline.
- Before enabling the pilot, agree how staff escalate partial handovers and post-pickup breakdowns. Record these as exceptions and hold trip completion until staff confirm each affected shipment's outcome and any remaining cargo is in authorized custody. A partial handover is recorded as a failed attempt with a partial-handover reason. Any onward movement of the remainder follows the operator's exception procedure. A delivered outcome requires the entire shipment to be handed over.

## Authorization, data integrity and audit

- Grant the existing company administrator and dispatcher roles explicit permissions for booking, trip planning, dispatch and delivery actions. Limit evidence reads to authorized company members. Django verifies the active membership and action permission and scopes every lookup, including nested records and references to customers, vehicles, drivers and stops.
- Use the existing session, CSRF and expected-company checks. Serialize competing allocation, dispatch, archive and role-change writes using the existing company locking interface as the starting design. Validate state and record versions and write the affected records and audit entries in the same transaction.
- Confirmation, dispatch and delivery recording must be safe to retry. A repeated authorized request with the same operation identifier and payload returns the original result. Reusing that identifier for a different payload returns a conflict.
- Audit confirmations, cancellations, assignments and releases, pickups, delays, delivery outcomes, corrections, custody handovers, retries and trip completion. Store actor, company, record references, action and time. Keep recipient names, address text and evidence content in scoped records and out of the generic audit payload.

## Acceptance and verification

- PostgreSQL and browser tests cover booking through trip completion. Include two synthetic shipments from a shared pickup going to separate stops. Record one successful delivery and one failed delivery, verify the trip stays open until custody is recorded, then retry the failed shipment on another trip.
- PostgreSQL concurrency tests cover competing driver-only and vehicle-only conflicts, touching windows, failed reassignment preserving the prior reservation, and dispatch competing with completion of an earlier trip that overran its window. Verify that cancellation, archive and a stale update each produce the expected state and resource availability.
- API tests cover invalid transitions, duplicate requests, audit rollback, revoked permissions, company switching and cross-company reads and references. Browser tests cover the same workflow in the existing Operations workspace, including validation, conflict recovery, keyboard use and light/dark themes.

## Operator approval

Confirm the pilot operator and operating timezone. Approve or revise the grouping and branch limits, resource reservations, manual readiness checks, and who can record or correct events. Confirm the minimum delivery evidence, who may view it, how long it is retained, and the procedure for failed deliveries, partial handovers and breakdowns. Once the remaining operator decisions are recorded, proceed with trip allocation and the pickup-to-delivery workflow.
