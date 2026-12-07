from rest_framework import serializers

from apps.fleet.models import Vehicle
from common.directories.serializers import DirectoryInput


class VehicleInput(DirectoryInput):
    pass


class VehicleOutput(serializers.ModelSerializer):
    company_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = Vehicle
        fields = [
            "id",
            "company_id",
            "code",
            "name",
            "is_active",
            "version",
            "created_at",
            "updated_at",
        ]
