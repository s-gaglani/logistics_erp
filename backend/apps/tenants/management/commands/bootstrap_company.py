from getpass import getpass

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_slug
from django.db import IntegrityError, transaction

from apps.accounts.models import AccessEvent, User
from apps.tenants.models import Company, Membership, RoleGrant


class Command(BaseCommand):
    help = (
        "Create a new company and its first "
        "administrator using a hidden "
        "password prompt."
    )

    def add_arguments(self, parser):
        parser.add_argument("--company", required=True)
        parser.add_argument("--slug", required=True)
        parser.add_argument("--username", required=True)

    def handle(self, *args, **options):
        user = User(username=options["username"])
        company = Company(name=options["company"], slug=options["slug"])
        try:
            user.full_clean(exclude=["password"])
            company.full_clean()
            validate_slug(company.slug)
            password = getpass("Administrator password: ")
            if password != getpass("Confirm password: "):
                raise CommandError("Passwords do not match.")
            validate_password(password, user)
        except ValidationError as error:
            raise CommandError("; ".join(error.messages)) from error
        try:
            with transaction.atomic():
                user.set_password(password)
                user.save()
                company.save()
                membership = Membership.objects.create(user=user, company=company)
                RoleGrant.objects.create(
                    membership=membership, role=RoleGrant.Role.ADMIN
                )
                AccessEvent.objects.create(
                    actor=user, company_id=company.id, action="bootstrap_company"
                )
        except IntegrityError as error:
            raise CommandError(
                "The company slug or username already exists."
            ) from error
        self.stdout.write(self.style.SUCCESS("Company and administrator created."))
