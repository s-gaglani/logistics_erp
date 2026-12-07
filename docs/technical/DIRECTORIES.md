# Operational directories

## Scope and permissions

Customers, vehicles and drivers provide the master records needed before booking and allocation. This increment implements create, read, full-form edit and archive/restore; it introduces no shipment, trip, delivery or financial state machine.

| Directory | Read | Manage |
| --- | --- | --- |
| Customers | Company administrator, dispatcher | Company administrator, dispatcher |
| Vehicles | Company administrator, dispatcher, fleet manager | Company administrator, fleet manager |
| Drivers | Company administrator, dispatcher, fleet manager | Company administrator, fleet manager |

Operations exposes all three directories; fleet exposes vehicles and drivers. Navigation uses membership permissions; every API request independently verifies active membership. Platform flags provide no bypass. Driver records do not create login accounts or portal access.

## Records and validation

Each record has a UUID, company ownership, code, name, active flag, version and UTC timestamps. Customer records additionally hold optional contact name, email and phone. Drivers have optional phone. Vehicle name is a descriptive label; its code is the registration identifier. Customer and driver codes are operator-assigned identifiers. Names need not be unique.

Codes are trimmed, uppercased and limited to 40 ASCII letters/digits, spaces, period, slash, underscore and hyphen; the first character must be a letter or digit. A PostgreSQL case-insensitive unique constraint covers code within each company and directory, including archived records. Other companies can reuse identifiers. This is identifier validation, not jurisdiction-specific registration verification.

Names are required, up to 160 characters. Contact name is up to 160, email up to 254, and phone up to 32. Phone accepts digits and common formatting characters. Blank optional contact fields are valid. Contact information remains in scoped records and responses; audit events store only field names, actor/target/company identifiers and active-state changes, without duplicating contact values.

## API

Paths are /api/v1/customers/, /api/v1/vehicles/ and /api/v1/drivers/. Each supports GET (list) and POST (create). Append a UUID and trailing slash for GET (detail) and PATCH (edit). DELETE and bulk operations are not exposed.

Lists have twenty rows per page, stable name/UUID ordering, optional search over name/code, and status=active|archived|all (default active). Search is bounded at 160 characters. Responses include company_id, count, next, previous and results. Detail and mutation responses also include company_id. The browser rejects responses from a different company context.

All writes require the session, CSRF token and expected_company_id. PATCH is a full-form update: send all editable fields, including blank optional contact fields, and the version last read. Omit version on POST. Unknown body fields are rejected. Ownership, timestamps and identifiers cannot be assigned by clients. See [OpenAPI](openapi.json) for schemas.

Validation/duplicate codes return 400, absent authentication 401, insufficient permissions or CSRF 403, foreign/missing records or unavailable pages 404, and changed company/version 409. Archived records remain readable in their company. Archiving is administrative availability only; it does not attest to driver licensing, vehicle compliance or availability for allocation.

## Transactions and module ownership

customers owns Customer, fleet owns Vehicle, and drivers owns Driver. Each exposes its own serializer, service and endpoints. common/directories holds the shared directory model fields and CRUD mechanics used by those three modules. It is not a general business workflow engine.

Writes use the existing public tenant locking interface: lock the company, recheck membership permissions, check record version, save, and append an audit event in one transaction. Company locking also coordinates with role administration; it deliberately serializes these short master-data writes. Reads remain paginated. A savepoint translates only the expected unique-identifier constraint into a field error; unexpected database errors propagate and roll back.

This uses [Django 5.2 functional unique constraints](https://docs.djangoproject.com/en/5.2/ref/models/constraints/) and [atomic savepoints](https://docs.djangoproject.com/en/5.2/topics/db/transactions/). No dependencies or external API keys are added.

## Migration and recovery

Three additive initial migrations create the customer, vehicle and driver tables, each depending on the existing tenant migration. Apply with uv run --locked python manage.py migrate before serving the new screens. Existing access and company records are preserved. Company foreign keys use PROTECT.

Review and test on an isolated PostgreSQL database before release. For rollback, revert application code while retaining the additive tables and their data; do not reverse populated migrations without a separately approved backup/data plan. Fix migration issues forward. No production deployment is part of this increment.

## Verification and limitations

PostgreSQL API tests cover CRUD, archive/restore, pagination, case-insensitive uniqueness, invalid input, unknown fields, CSRF, tenant scope, inactive access, permissions, rollback and concurrent updates/creation. Browser tests cover all directories, duplicates, archive/restore, themes, narrow layout, dispatcher read-only fleet access, unsaved company switching, loading failures and stale-edit preservation.

Capacity, vehicle/driver documents and expiry, driver-account linkage, customer addresses, branch scope, imports and assignment are later increments. Booking/trip relationships, overlap rules and proof-of-delivery evidence remain pending decisions.
