import uuid

from django.db import models


class Shipment(models.Model):
    class Status(models.TextChoices):
        AWAITING_DISPATCH = "awaiting_dispatch", "Awaiting dispatch"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.OneToOneField(
        "orders.Order", on_delete=models.PROTECT, related_name="shipment"
    )
    status = models.CharField(
        max_length=24, choices=Status, default=Status.AWAITING_DISPATCH
    )
    confirmation_key = models.UUIDField(editable=False)
    confirmation_version = models.PositiveIntegerField(editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=("awaiting_dispatch", "cancelled")),
                name="shipments_shipment_valid_status",
            )
        ]
