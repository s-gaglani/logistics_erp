import os

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.conf import settings  # noqa: E402
from django.db import transaction  # noqa: E402

from apps.accounts.models import User  # noqa: E402
from apps.tenants.models import Company, Membership, RoleGrant  # noqa: E402


def main():
    if settings.DATABASES["default"]["NAME"] != "test_logistics_e2e":
        raise RuntimeError("Browser fixtures require the test_logistics_e2e database.")
    password = os.environ["E2E_PASSWORD"]
    with transaction.atomic():
        user, _ = User.objects.get_or_create(username="browser-operator")
        user.set_password(password)
        user.save()
        for slug, name, role in [
            ("alpha", "Alpha Transport", "dispatcher"),
            ("beta", "Beta Transport", "fleet_manager"),
        ]:
            company, _ = Company.objects.get_or_create(
                slug=slug, defaults={"name": name}
            )
            membership, _ = Membership.objects.get_or_create(user=user, company=company)
            RoleGrant.objects.get_or_create(membership=membership, role=role)

        admin, _ = User.objects.get_or_create(username="browser-admin")
        admin.set_password(password)
        admin.save()
        membership, _ = Membership.objects.get_or_create(
            user=admin, company=Company.objects.get(slug="alpha")
        )
        RoleGrant.objects.get_or_create(membership=membership, role="company_admin")


if __name__ == "__main__":
    main()
