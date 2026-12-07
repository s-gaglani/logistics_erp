from rest_framework import serializers

from apps.drivers.models import Driver
from common.directories.serializers import DirectoryInput


class DriverInput(DirectoryInput):
    phone = serializers.RegexField(r"^[0-9+(). /-]*$", max_length=32, allow_blank=True)


class DriverOutput(serializers.ModelSerializer):
    company_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Driver
        fields = [
            "id",
            "company_id",
            "code",
            "name",
            "phone",
            "is_active",
            "version",
            "created_at",
            "updated_at",
        ]
