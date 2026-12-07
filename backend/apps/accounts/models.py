import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)


class LoginBucket(models.Model):
    key = models.CharField(max_length=64, primary_key=True)
    attempts = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(db_index=True)


class AccessEvent(models.Model):
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    company_id = models.UUIDField(null=True)
    action = models.CharField(max_length=40)
    target_id = models.UUIDField(null=True)
    changes = models.JSONField(default=dict)
    occurred_at = models.DateTimeField(auto_now_add=True)
