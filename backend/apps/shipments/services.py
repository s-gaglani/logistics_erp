from apps.shipments.models import Shipment


def create_for_confirmed_order(order, *, confirmation_key):
    return Shipment.objects.create(
        order=order,
        confirmation_key=confirmation_key,
        confirmation_version=order.version,
    )


def cancel_awaiting_dispatch(shipment):
    shipment.status = Shipment.Status.CANCELLED
    shipment.save(update_fields=["status"])
