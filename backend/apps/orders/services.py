from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.services import record_access_event
from apps.customers.models import Customer
from apps.orders.models import Order
from apps.orders.selectors import get_order
from apps.shipments import services as shipments
from apps.shipments.models import Shipment
from apps.tenants.services import Conflict, lock_company


def audit(request, order, action, changes):
    record_access_event(
        request.user, order.customer.company_id, action, order.id, changes
    )


@transaction.atomic
def save_booking(
    request, *, expected_company_id, customer_id, order_id=None, version=None, **details
):
    company, _ = lock_company(request, expected_company_id, "orders.manage")
    order = Order() if order_id is None else get_order(company.id, order_id)
    if order_id is not None:
        if order.version != version:
            raise Conflict()
        if order.status != Order.Status.DRAFT:
            raise Conflict("Only draft bookings can be edited.")

    customer = Customer.objects.filter(company=company, pk=customer_id).first()
    if customer is None or (
        not customer.is_active and order.customer_id != customer_id
    ):
        raise ValidationError({"customer_id": ["Select an active customer."]})

    changed_fields = [
        field for field, value in details.items() if getattr(order, field) != value
    ]
    if order.customer_id != customer_id:
        changed_fields.append("customer_id")
    order.customer = customer
    for field, value in details.items():
        setattr(order, field, value)
    if order_id is not None:
        order.version += 1
    order.save()
    audit(
        request,
        order,
        "booking_created" if order_id is None else "booking_updated",
        {"fields": sorted(changed_fields)},
    )
    return order


@transaction.atomic
def confirm_booking(request, order_id, *, expected_company_id, version, operation_id):
    company, _ = lock_company(request, expected_company_id, "orders.confirm")
    order = get_order(company.id, order_id)
    shipment = getattr(order, "shipment", None)
    if shipment is not None and shipment.confirmation_key == operation_id:
        if shipment.confirmation_version != version + 1:
            raise Conflict("This operation ID was used with a different version.")
        return shipment

    if order.version != version:
        raise Conflict()
    if order.status != Order.Status.DRAFT:
        raise Conflict("Only draft bookings can be confirmed.")
    missing = {
        field: ["Required to confirm the booking."]
        for field in (
            "pickup_address",
            "delivery_address",
            "cargo_description",
            "cargo_unit",
        )
        if not getattr(order, field).strip()
    }
    if order.cargo_quantity is None:
        missing["cargo_quantity"] = [
            "Enter a positive quantity to confirm the booking."
        ]
    if not order.customer.is_active:
        missing["customer_id"] = ["Select an active customer."]
    if missing:
        raise ValidationError(missing)

    order.status = Order.Status.CONFIRMED
    order.customer_name_at_confirmation = order.customer.name
    order.version += 1
    order.save(
        update_fields=[
            "status",
            "customer_name_at_confirmation",
            "version",
            "updated_at",
        ]
    )
    shipment = shipments.create_for_confirmed_order(
        order, confirmation_key=operation_id
    )
    audit(
        request,
        order,
        "booking_confirmed",
        {
            "before": Order.Status.DRAFT,
            "after": order.status,
            "shipment_id": str(shipment.id),
        },
    )
    return shipment


@transaction.atomic
def cancel_booking(request, order_id, *, expected_company_id, version):
    company, _ = lock_company(request, expected_company_id, "orders.cancel")
    order = get_order(company.id, order_id)
    if order.version != version:
        raise Conflict()
    if order.status == Order.Status.CANCELLED:
        raise Conflict("This booking is already cancelled.")

    shipment = getattr(order, "shipment", None)
    if shipment is not None and shipment.status != Shipment.Status.AWAITING_DISPATCH:
        raise Conflict("The shipment is unavailable for cancellation.")

    previous = order.status
    order.status = Order.Status.CANCELLED
    order.version += 1
    order.save(update_fields=["status", "version", "updated_at"])
    if shipment is not None:
        shipments.cancel_awaiting_dispatch(shipment)
    audit(
        request,
        order,
        "booking_cancelled",
        {
            "before": previous,
            "after": order.status,
            "shipment_id": str(shipment.id) if shipment else None,
        },
    )
    return order
