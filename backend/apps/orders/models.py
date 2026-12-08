import uuid

from django.db import models


class Order(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # The customer determines company ownership. Keeping one ownership path
    # prevents an order from pointing at a customer in a different company.
    customer = models.ForeignKey("customers.Customer", on_delete=models.PROTECT)
    customer_name_at_confirmation = models.CharField(max_length=160, blank=True)
    pickup_address = models.CharField(max_length=300, blank=True)
    delivery_address = models.CharField(max_length=300, blank=True)
    cargo_description = models.CharField(max_length=240, blank=True)
    cargo_quantity = models.DecimalField(
        max_digits=10, decimal_places=3, null=True, blank=True
    )
    cargo_unit = models.CharField(max_length=32, blank=True)
    status = models.CharField(max_length=16, choices=Status, default=Status.DRAFT)
    version = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status__in=("draft", "confirmed", "cancelled")),
                name="orders_order_valid_status",
            ),
            models.CheckConstraint(
                condition=models.Q(cargo_quantity__gt=0),
                name="orders_order_positive_quantity",
            ),
            models.CheckConstraint(
                condition=(
                    ~models.Q(status="confirmed")
                    | models.Q(
                        pickup_address__regex=r"\S",
                        delivery_address__regex=r"\S",
                        cargo_description__regex=r"\S",
                        cargo_unit__regex=r"\S",
                        cargo_quantity__isnull=False,
                    )
                ),
                name="orders_confirmed_required_details",
            ),
        ]
