# Booking and shipment API

Company administrators and dispatchers can create and edit draft bookings, confirm them, and cancel them before dispatch. Django checks explicit action permissions and active company membership on every request. Open Operations and dispatch and select Orders & bookings. The list supports search, status filters and pagination. Each booking has a direct detail URL with its shipment, available activity timestamps, and permitted actions. Each stop uses one address field for its street and city. The list shows order UUIDs, and the detail screen shows the full route.

## Record lifecycle

A draft order represents one customer and one consignment. The customer is the only business field required to save a draft. Confirmation requires pickup and delivery addresses, a cargo description, a positive quantity and its unit. An incomplete confirmation returns HTTP 400 with a message for each missing field. The draft retains its version and no shipment is created. Creating a draft or choosing a different customer requires an active company customer. A draft with a subsequently archived customer can still be edited, and confirmation requires choosing or restoring an active customer.

Confirmation freezes the order details and customer name and creates one shipment in Awaiting dispatch. The shipment uses the frozen order for cargo and addresses. Cancelling a draft creates no shipment. Cancelling a confirmed booking cancels its awaiting-dispatch shipment and retains both records. Later dispatch work must enforce the pilot's prerequisite that a shipment be detached before cancellation.

## HTTP contract

| Method and path | Permission | Result |
| --- | --- | --- |
| GET /api/v1/orders/ | orders.read | Company-scoped list, 20 per page, newest first. Search by customer name or code, cargo description or full booking UUID. Filter by all, draft, confirmed or cancelled. |
| POST /api/v1/orders/ | orders.manage | Create a draft and return its details with HTTP 201. |
| GET /api/v1/orders/{order_id}/ | orders.read | Booking details with the associated shipment summary, when one exists. |
| PATCH /api/v1/orders/{order_id}/ | orders.manage | Supply the customer and current version. Omitted address and cargo fields retain their values. Clear text with an empty string or quantity with null. |
| POST /api/v1/orders/{order_id}/confirm/ | orders.confirm | Confirm and return a receipt with its shipment UUID and confirmation time. |
| POST /api/v1/orders/{order_id}/cancel/ | orders.cancel | Cancel the booking and any associated awaiting-dispatch shipment. |

Writes require a Django session, CSRF token and expected_company_id. PATCH and actions require the order version. Confirmation requires a client-generated operation_id. Within one order, an authorized replay with the same operation ID and initial version returns the original receipt, even after cancellation. Reusing the ID with a different version returns 409. Read the detail endpoint for current state. Invalid input returns 400, authentication or authorization failures return 401 or 403, and records outside the active company return 404. A stale company selection or version, or an invalid transition, returns 409. See the [OpenAPI contract](openapi.json).

## Ownership and rollout

Orders derive ownership from the referenced customer. Shipments derive ownership from the order through a unique, protected foreign key. The orders service coordinates confirmation and cancellation with the shipments service under the existing company row lock. The order change, shipment change and audit event commit together. Audit metadata records field names, transitions and identifiers. Addresses, customer names and cargo values stay in scoped records.

Apply `orders.0002_allow_incomplete_drafts` with `uv run --locked python manage.py migrate` before enabling customer-only drafts. Clients must accept empty address and cargo text and a nullable quantity on draft and cancelled records. Existing complete orders keep their values. Once incomplete records exist, use a forward fix. Restoring the old mandatory columns and checks requires reconciling those records first. Dispatch, trip allocation and delivery evidence remain subject to the open pilot decisions.
