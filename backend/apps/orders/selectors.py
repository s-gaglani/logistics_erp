from uuid import UUID

from django.db.models import Q
from rest_framework.exceptions import NotFound

from apps.orders.models import Order


def company_orders(company_id):
    return Order.objects.filter(customer__company_id=company_id).select_related(
        "customer", "shipment"
    )


def get_order(company_id, order_id):
    order = company_orders(company_id).filter(pk=order_id).first()
    if order is None:
        raise NotFound("Booking unavailable.")
    return order


def list_orders(company_id, *, search, status):
    orders = company_orders(company_id)
    if status != "all":
        orders = orders.filter(status=status)
    if search:
        matches = (
            Q(customer__name__icontains=search)
            | Q(customer__code__icontains=search)
            | Q(customer_name_at_confirmation__icontains=search)
            | Q(cargo_description__icontains=search)
        )
        try:
            matches |= Q(pk=UUID(search))
        except ValueError:
            pass
        orders = orders.filter(matches)
    return orders.order_by("-created_at", "-pk")
