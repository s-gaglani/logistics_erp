from decimal import Decimal

from rest_framework import serializers

from apps.orders.models import Order
from apps.shipments.models import Shipment


class CompanyContextInput(serializers.Serializer):
    expected_company_id = serializers.UUIDField()

    def validate(self, attrs):
        if set(self.initial_data) - self.fields.keys():
            raise serializers.ValidationError(
                {"non_field_errors": ["Unrecognized fields are not accepted."]}
            )
        return attrs


class BookingInput(CompanyContextInput):
    customer_id = serializers.UUIDField()
    pickup_address = serializers.CharField(
        max_length=300, required=False, allow_blank=True
    )
    delivery_address = serializers.CharField(
        max_length=300, required=False, allow_blank=True
    )
    cargo_description = serializers.CharField(
        max_length=240, required=False, allow_blank=True
    )
    cargo_quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=3,
        min_value=Decimal("0.001"),
        required=False,
        allow_null=True,
    )
    cargo_unit = serializers.CharField(max_length=32, required=False, allow_blank=True)


class BookingUpdateInput(BookingInput):
    version = serializers.IntegerField(min_value=0, max_value=2_147_483_647)


class BookingActionInput(CompanyContextInput):
    version = serializers.IntegerField(min_value=0, max_value=2_147_483_647)


class ConfirmationInput(BookingActionInput):
    operation_id = serializers.UUIDField()


class BookingQuery(serializers.Serializer):
    search = serializers.CharField(max_length=160, allow_blank=True, default="")
    status = serializers.ChoiceField(
        choices=["all", *Order.Status.values], default="all"
    )


class ShipmentSummary(serializers.ModelSerializer):
    class Meta:
        model = Shipment
        fields = ("id", "status", "created_at")


class BookingRow(serializers.ModelSerializer):
    company_id = serializers.UUIDField(source="customer.company_id")
    customer_code = serializers.CharField(source="customer.code")
    customer_name = serializers.SerializerMethodField()
    shipment = ShipmentSummary(read_only=True, allow_null=True)

    def get_customer_name(self, order):
        return order.customer_name_at_confirmation or order.customer.name

    class Meta:
        model = Order
        fields = (
            "id",
            "company_id",
            "customer_id",
            "customer_code",
            "customer_name",
            "cargo_description",
            "cargo_quantity",
            "cargo_unit",
            "status",
            "version",
            "shipment",
            "created_at",
            "updated_at",
        )


class BookingDetail(BookingRow):
    customer_active = serializers.BooleanField(source="customer.is_active")

    class Meta(BookingRow.Meta):
        fields = BookingRow.Meta.fields + (
            "customer_active",
            "pickup_address",
            "delivery_address",
        )


class ConfirmationReceipt(serializers.ModelSerializer):
    company_id = serializers.UUIDField(source="order.customer.company_id")
    shipment_id = serializers.UUIDField(source="id")
    version = serializers.IntegerField(source="confirmation_version")
    confirmed_at = serializers.DateTimeField(source="created_at")

    class Meta:
        model = Shipment
        fields = ("company_id", "order_id", "shipment_id", "version", "confirmed_at")
