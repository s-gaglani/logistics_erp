from decimal import Decimal
from getpass import getpass
from types import SimpleNamespace
from uuid import NAMESPACE_URL, uuid5

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_slug
from django.db import IntegrityError, transaction
from django.db.models import Count
from rest_framework.exceptions import APIException

from apps.accounts.models import AccessEvent, User
from apps.accounts.services import record_access_event
from apps.customers.models import Customer
from apps.customers.services import save_customer
from apps.drivers.models import Driver
from apps.drivers.services import save_driver
from apps.fleet.models import Vehicle
from apps.fleet.services import save_vehicle
from apps.orders.services import cancel_booking, confirm_booking, save_booking
from apps.shipments.models import Shipment
from apps.tenants.models import Company, Membership, RoleGrant

COMPANY_NAME = "Demo Roadways"
# Audit action that marks records created by this command. Existing audit rows
# are never edited; reruns read these markers instead.
MARKER = "demo_seed"

# Fictional customers, vehicles and drivers. Contacts use the reserved
# example.com domain and the 555-01xx range reserved for fiction.
CUSTOMERS = [
    ("DEMO-C001", "Harbor & Pine Supply Co.", "Maya Whitfield", "555 0101", False),
    ("DEMO-C002", "Brightwater Foods Ltd.", "Daniel Okafor", "555 0102", False),
    ("DEMO-C003", "Cedar Ridge Hardware", "Lena Kowalski", "555 0103", False),
    ("DEMO-C004", "Northvale Medical Supplies", "Samir Haddad", "555 0104", False),
    ("DEMO-C005", "Stonebridge Furniture", "Clara Mendes", "555 0105", False),
    ("DEMO-C006", "Old Mill Textiles (closed account)", "Peter Lindgren", "", True),
]
VEHICLES = [
    ("DEMO-V01", "Box truck 7.5 t", False),
    ("DEMO-V02", "Refrigerated van 3.5 t", False),
    ("DEMO-V03", "Flatbed truck 18 t", False),
    ("DEMO-V04", "Curtain-side trailer (sold)", True),
]
DRIVERS = [
    ("DEMO-D01", "Elena Marsh", "555 0111", False),
    ("DEMO-D02", "Tomas Reyes", "555 0112", False),
    ("DEMO-D03", "Nadia Petrov", "555 0113", False),
    ("DEMO-D04", "Gareth Boyle (left company)", "555 0114", True),
]

# One booking per lifecycle example. Steps run through the booking services.
SCENARIOS = [
    {
        "key": "draft_customer_only",
        "customer": "DEMO-C001",
        "cargo": {},
        "steps": (),
    },
    {
        "key": "draft_ready_to_confirm",
        "customer": "DEMO-C002",
        "cargo": {
            "pickup_address": "Unit 4, Riverside Industrial Park, Northvale",
            "delivery_address": "118 Market Street, Eastgate",
            "cargo_description": "Chilled dairy, palletised",
            "cargo_quantity": Decimal("12"),
            "cargo_unit": "pallets",
        },
        "steps": (),
    },
    {
        "key": "confirmed",
        "customer": "DEMO-C003",
        "cargo": {
            "pickup_address": "Warehouse 9, Quarry Road, Westfield",
            "delivery_address": "56 Foundry Lane, Harlow Cross",
            "cargo_description": "Power tools and fixings",
            "cargo_quantity": Decimal("340.5"),
            "cargo_unit": "kg",
        },
        "steps": ("confirm",),
    },
    {
        "key": "cancelled_draft",
        "customer": "DEMO-C004",
        "cargo": {
            "pickup_address": "2 Clinic Way, Northvale",
            "delivery_address": "Dock 3, Southport Hospital",
            "cargo_description": "Sterile dressings",
            "cargo_quantity": Decimal("8"),
            "cargo_unit": "cartons",
        },
        "steps": ("cancel",),
    },
    {
        "key": "cancelled_after_confirmation",
        "customer": "DEMO-C005",
        "cargo": {
            "pickup_address": "Showroom 1, Stonebridge Trade Park",
            "delivery_address": "73 Orchard Close, Lakeside",
            "cargo_description": "Boxed dining furniture",
            "cargo_quantity": Decimal("6"),
            "cargo_unit": "units",
        },
        "steps": ("confirm", "cancel"),
    },
]


class Command(BaseCommand):
    help = (
        "Create or complete the Demo Roadways sample company. Safe to rerun: "
        "existing records and passwords are never changed."
    )

    def add_arguments(self, parser):
        parser.add_argument("--company-slug", required=True)
        parser.add_argument("--admin-username", required=True)
        parser.add_argument("--dispatcher-username", default="demo-dispatcher")
        parser.add_argument("--fleet-username", default="demo-fleet-manager")

    def handle(self, *args, **options):
        slug = options["company_slug"]
        names = {
            RoleGrant.Role.ADMIN: options["admin_username"],
            RoleGrant.Role.DISPATCHER: options["dispatcher_username"],
            RoleGrant.Role.FLEET: options["fleet_username"],
        }
        if len({name.casefold() for name in names.values()}) != len(names):
            raise CommandError("The three usernames must be different.")
        try:
            validate_slug(slug)
            for name in names.values():
                # Format only: existing demo usernames are expected on a rerun.
                User._meta.get_field("username").clean(name, None)
        except ValidationError as error:
            raise CommandError("; ".join(error.messages)) from error

        # Read-only checks first, so a conflict stops before anything is asked
        # or written.
        _, users = self.inspect(slug, names)
        password = None
        admin_role = RoleGrant.Role.ADMIN
        if users[admin_role] is None:
            password = self.prompt_password(names[admin_role])

        self.counts = {}
        self.created_accounts = []
        try:
            with transaction.atomic():
                company, users = self.inspect(slug, names, lock=True)
                if users[admin_role] is None and password is None:
                    raise CommandError("An administrator password is required.")
                company = self.ensure_company(company, slug, names, users, password)
                self.seed_records(company, users[admin_role])
        except APIException as error:
            raise CommandError(
                f"The application rejected a record: {error.detail}"
            ) from error
        except IntegrityError as error:
            raise CommandError(
                "A conflicting change occurred while seeding. Nothing was saved; "
                "run the command again."
            ) from error
        self.report(company)

    def inspect(self, slug, names, lock=False):
        """Return the demo company and accounts, or stop on unrelated data."""
        companies = Company.objects.filter(slug=slug)
        company = (companies.select_for_update() if lock else companies).first()
        users = {
            role: User.objects.filter(username__iexact=name).first()
            for role, name in names.items()
        }
        if company is None:
            for role, user in users.items():
                if user is not None:
                    raise CommandError(
                        f"The username '{user.username}' already exists and is not "
                        f"part of {COMPANY_NAME}. Nothing was written."
                    )
            return None, users
        if not AccessEvent.objects.filter(
            company_id=company.id, action=MARKER, changes__kind="company"
        ).exists():
            raise CommandError(
                f"The company slug '{slug}' belongs to an existing company that "
                "this command did not create. Nothing was written."
            )
        for role, user in users.items():
            member = (
                user is not None
                and Membership.objects.filter(company=company, user=user).exists()
            )
            if user is not None and not member:
                raise CommandError(
                    f"The username '{user.username}' exists but is not a member of "
                    f"{COMPANY_NAME}. Nothing was written."
                )
        if users[RoleGrant.Role.ADMIN] is None:
            raise CommandError(
                f"{COMPANY_NAME} already exists with a different administrator. "
                "Use its original --admin-username. Nothing was written."
            )
        return company, users

    def prompt_password(self, username):
        password = getpass(f"Password for the demo administrator '{username}': ")
        if password != getpass("Confirm password: "):
            raise CommandError("Passwords do not match.")
        try:
            validate_password(password, User(username=username))
        except ValidationError as error:
            raise CommandError("; ".join(error.messages)) from error
        return password

    def ensure_company(self, company, slug, names, users, password):
        admin_role = RoleGrant.Role.ADMIN
        created_company = company is None
        if created_company:
            company = Company(name=COMPANY_NAME, slug=slug)
            company.full_clean()
            company.save()
        accounts = {}
        for role, name in names.items():
            user = users[role]
            created_user = user is None
            if created_user:
                user = User(username=name)
                user.full_clean(exclude=["password"])
                if role == admin_role:
                    user.set_password(password)
                else:
                    # No password until the owner sets one deliberately.
                    user.set_unusable_password()
                user.save()
            accounts[role] = user
            self.tally("Accounts", created_user)
            if created_user:
                self.created_accounts.append((role, name))
            membership, created_member = Membership.objects.get_or_create(
                company=company, user=user
            )
            if created_member:
                RoleGrant.objects.create(membership=membership, role=role)
                if role != admin_role:
                    record_access_event(
                        accounts[admin_role],
                        company.id,
                        "member_created",
                        membership.id,
                        {"roles": [role], "is_active": True},
                    )
            if created_company and role == admin_role:
                record_access_event(
                    user, company.id, MARKER, company.id, {"kind": "company"}
                )
        users.update(accounts)
        self.created_company = created_company
        return company

    def seed_records(self, company, admin):
        actor = SimpleNamespace(
            user=admin,
            session={
                "membership_id": str(
                    Membership.objects.get(company=company, user=admin).id
                )
            },
        )
        scope = {"expected_company_id": company.id}
        for label, model, save, rows in [
            (
                "Customers",
                Customer,
                save_customer,
                [
                    (
                        code,
                        {
                            "name": name,
                            "contact_name": contact,
                            "email": f"{contact.split()[0].lower()}@example.com",
                            "phone": f"+1 {phone}" if phone else "",
                        },
                        archived,
                    )
                    for code, name, contact, phone, archived in CUSTOMERS
                ],
            ),
            (
                "Vehicles",
                Vehicle,
                save_vehicle,
                [(code, {"name": name}, archived) for code, name, archived in VEHICLES],
            ),
            (
                "Drivers",
                Driver,
                save_driver,
                [
                    (code, {"name": name, "phone": f"+1 {phone}"}, archived)
                    for code, name, phone, archived in DRIVERS
                ],
            ),
        ]:
            for code, fields, archived in rows:
                if model.objects.filter(company=company, code__iexact=code).exists():
                    self.tally(label, False)
                    continue
                values = {**scope, "code": code, "is_active": True, **fields}
                record = save(actor, values)
                if archived:
                    save(
                        actor,
                        {**values, "version": record.version, "is_active": False},
                        record.id,
                    )
                self.tally(label, True)
        for scenario in SCENARIOS:
            self.ensure_booking(actor, company, admin, scenario)

    def ensure_booking(self, actor, company, admin, scenario):
        done = AccessEvent.objects.filter(
            company_id=company.id,
            action=MARKER,
            changes__kind="booking",
            changes__scenario=scenario["key"],
        ).exists()
        if done:
            self.tally("Bookings", False)
            return
        customer = Customer.objects.filter(
            company=company, code=scenario["customer"]
        ).first()
        if customer is None:
            raise CommandError(
                f"Customer {scenario['customer']} is missing, so the "
                f"'{scenario['key']}' booking cannot be created."
            )
        scope = {"expected_company_id": company.id}
        order = save_booking(
            actor, customer_id=customer.id, **scope, **scenario["cargo"]
        )
        for step in scenario["steps"]:
            order.refresh_from_db()
            if step == "confirm":
                operation = uuid5(
                    NAMESPACE_URL, f"demo-seed:{company.id}:{scenario['key']}"
                )
                confirm_booking(
                    actor,
                    order.id,
                    version=order.version,
                    operation_id=operation,
                    **scope,
                )
            else:
                cancel_booking(actor, order.id, version=order.version, **scope)
        record_access_event(
            admin,
            company.id,
            MARKER,
            order.id,
            {"kind": "booking", "scenario": scenario["key"]},
        )
        self.tally("Bookings", True)

    def tally(self, label, created):
        counts = self.counts.setdefault(label, [0, 0])
        counts[0 if created else 1] += 1

    def report(self, company):
        outcome = "created" if self.created_company else "already existed"
        self.stdout.write(
            self.style.SUCCESS(f"{COMPANY_NAME} ({company.slug}) {outcome}.")
        )
        for label, (created, existing) in self.counts.items():
            self.stdout.write(f"  {label}: {created} created, {existing} existing")
        statuses = {
            row["status"]: row["total"]
            for row in Shipment.objects.filter(order__customer__company=company)
            .values("status")
            .annotate(total=Count("id"))
        }
        self.stdout.write(
            "  Shipments in company: "
            + ", ".join(
                f"{label} {statuses.get(value, 0)}"
                for value, label in Shipment.Status.choices
            )
        )
        for role, name in self.created_accounts:
            note = (
                "password set by you"
                if role == RoleGrant.Role.ADMIN
                else "no usable password until you set one"
            )
            self.stdout.write(f"  {RoleGrant.Role(role).label}: {name} ({note})")
