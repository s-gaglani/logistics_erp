from rest_framework import serializers

from apps.customers.models import Customer
from common.directories.serializers import DirectoryInput


class CustomerInput(DirectoryInput):
    contact_name = serializers.CharField(max_length=160, allow_blank=True)
    email = serializers.EmailField(max_length=254, allow_blank=True)
    phone = serializers.RegexField(r"^[0-9+(). /-]*$", max_length=32, allow_blank=True)


class CustomerOutput(serializers.ModelSerializer):
    company_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Customer
        fields = [
            "id",
            "company_id",
            "code",
            "name",
            "contact_name",
            "email",
            "phone",
            "is_active",
            "version",
            "created_at",
            "updated_at",
        ]
