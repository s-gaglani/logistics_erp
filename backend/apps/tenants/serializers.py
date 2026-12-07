from rest_framework import serializers

from apps.tenants.models import Membership, RoleGrant


class CompanyUpdate(serializers.Serializer):
    expected_company_id = serializers.UUIDField()
    version = serializers.IntegerField(min_value=0)
    name = serializers.CharField(max_length=160)


class MemberCreate(serializers.Serializer):
    expected_company_id = serializers.UUIDField()
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(
        max_length=1024, trim_whitespace=False, write_only=True
    )
    roles = serializers.ListField(
        child=serializers.ChoiceField(choices=RoleGrant.Role.choices), allow_empty=False
    )


class MemberUpdate(serializers.Serializer):
    expected_company_id = serializers.UUIDField()
    version = serializers.IntegerField(min_value=0)
    is_active = serializers.BooleanField()
    roles = serializers.ListField(
        child=serializers.ChoiceField(choices=RoleGrant.Role.choices), allow_empty=False
    )


class MemberOutput(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username")
    roles = serializers.SerializerMethodField()
    account_active = serializers.BooleanField(source="user.is_active")

    class Meta:
        model = Membership
        fields = ["id", "username", "is_active", "account_active", "roles", "version"]

    def get_roles(self, member):
        return sorted(grant.role for grant in member.role_grants.all())
