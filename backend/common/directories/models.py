import uuid

from django.db import models
from django.db.models.functions import Lower


class DirectoryRecord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey("tenants.Company", on_delete=models.PROTECT)
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=160)
    is_active = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        constraints = [
            models.UniqueConstraint(
                Lower("code"), "company", name="%(app_label)s_%(class)s_code_unique"
            ),
            models.CheckConstraint(
                condition=~models.Q(code="") & ~models.Q(name=""),
                name="%(app_label)s_%(class)s_required",
            ),
        ]
        indexes = [
            models.Index(
                fields=["company", "name", "id"], name="%(app_label)s_%(class)s_list"
            )
        ]
