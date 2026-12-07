from django.db import models

from common.directories.models import DirectoryRecord


class Driver(DirectoryRecord):
    phone = models.CharField(max_length=32, blank=True)
