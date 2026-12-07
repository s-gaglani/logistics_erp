from django.db import models

from common.directories.models import DirectoryRecord


class Customer(DirectoryRecord):
    contact_name = models.CharField(max_length=160, blank=True)
    email = models.EmailField(max_length=254, blank=True)
    phone = models.CharField(max_length=32, blank=True)
