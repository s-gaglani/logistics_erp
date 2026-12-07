from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import LoginBucket


class Command(BaseCommand):
    help = "Remove expired login rate-limit buckets and database sessions."

    def handle(self, *args, **options):
        LoginBucket.objects.filter(expires_at__lte=timezone.now()).delete()
        call_command("clearsessions")
        self.stdout.write("Expired access records cleared.")
