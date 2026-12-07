import uuid

from django.conf import settings
from django.db import models


class Company(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=160)
    slug = models.SlugField(unique=True)
    is_active = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=0)


class Membership(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    is_active = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "company"], name="unique_company_membership"
            )
        ]


class RoleGrant(models.Model):
    class Role(models.TextChoices):
        ADMIN = "company_admin", "Company administrator"
        DISPATCHER = "dispatcher", "Dispatcher"
        FLEET = "fleet_manager", "Fleet manager"

    membership = models.ForeignKey(
        Membership, on_delete=models.CASCADE, related_name="role_grants"
    )
    role = models.CharField(max_length=24, choices=Role.choices)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["membership", "role"], name="unique_membership_role"
            ),
            models.CheckConstraint(
                condition=models.Q(
                    role__in=["company_admin", "dispatcher", "fleet_manager"]
                ),
                name="valid_membership_role",
            ),
        ]
