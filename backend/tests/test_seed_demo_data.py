from contextlib import redirect_stdout
from io import StringIO
from secrets import token_urlsafe
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from rest_framework.exceptions import APIException
from rest_framework.test import APIClient

from apps.accounts.models import AccessEvent, User
from apps.customers.models import Customer
from apps.drivers.models import Driver
from apps.fleet.models import Vehicle
from apps.orders.models import Order
from apps.shipments.models import Shipment
from apps.tenants.models import Company, Membership, RoleGrant
from apps.tenants.tests import member

COMMAND = "apps.tenants.management.commands.seed_demo_data"
SLUG = "demo-roadways"
ADMIN = "demo-admin"
DISPATCHER = "demo-dispatcher"
FLEET = "demo-fleet-manager"


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    SESSION_COOKIE_SECURE=False,
    CSRF_COOKIE_SECURE=False,
)
class SeedDemoDataTests(TestCase):
    def setUp(self):
        # Generated per test; never a real credential and never printed.
        self.password = f"Aa1-{token_urlsafe(18)}"

    def seed(self, *, prompts=True, slug=SLUG, admin=ADMIN):
        answers = [self.password, self.password] if prompts else []
        output = StringIO()
        with patch(f"{COMMAND}.getpass", side_effect=answers) as asked:
            with redirect_stdout(output):
                call_command("seed_demo_data", company_slug=slug, admin_username=admin)
        self.assertEqual(asked.call_count, len(answers))
        text = output.getvalue()
        self.assertNotIn(self.password, text)
        return text

    def company(self):
        return Company.objects.get(slug=SLUG)

    def snapshot(self):
        return {
            model.__name__: model.objects.count()
            for model in (
                User,
                Company,
                Membership,
                RoleGrant,
                Customer,
                Vehicle,
                Driver,
                Order,
                Shipment,
                AccessEvent,
            )
        }

    def test_first_run_creates_the_documented_demo_company(self):
        text = self.seed()
        company = self.company()
        self.assertEqual(company.name, "Demo Roadways")
        self.assertIn("Customers: 6 created, 0 existing", text)
        self.assertIn("Bookings: 5 created, 0 existing", text)
        self.assertIn("Awaiting dispatch 1, Cancelled 1", text)

        roles = {
            member.user.username: sorted(
                member.role_grants.values_list("role", flat=True)
            )
            for member in Membership.objects.filter(company=company)
        }
        self.assertEqual(
            roles,
            {
                ADMIN: ["company_admin"],
                DISPATCHER: ["dispatcher"],
                FLEET: ["fleet_manager"],
            },
        )
        admin = User.objects.get(username=ADMIN)
        self.assertTrue(admin.check_password(self.password))
        for user in User.objects.filter(username__in=[ADMIN, DISPATCHER, FLEET]):
            self.assertFalse(user.is_superuser or user.is_staff)
        for username in (DISPATCHER, FLEET):
            user = User.objects.get(username=username)
            self.assertFalse(user.has_usable_password())

        for model, active, archived in [
            (Customer, 5, 1),
            (Vehicle, 3, 1),
            (Driver, 3, 1),
        ]:
            records = model.objects.filter(company=company)
            self.assertEqual(records.filter(is_active=True).count(), active)
            self.assertEqual(records.filter(is_active=False).count(), archived)
        for customer in Customer.objects.filter(company=company).exclude(email=""):
            self.assertTrue(customer.email.endswith("@example.com"))

    def test_booking_and_shipment_examples_cover_each_lifecycle_state(self):
        self.seed()
        orders = {
            order.cargo_description or "(customer only)": order
            for order in Order.objects.filter(customer__company=self.company())
        }
        self.assertEqual(len(orders), 5)
        statuses = sorted(order.status for order in orders.values())
        self.assertEqual(
            statuses, ["cancelled", "cancelled", "confirmed", "draft", "draft"]
        )

        customer_only = orders["(customer only)"]
        self.assertEqual(customer_only.status, "draft")
        self.assertEqual(customer_only.pickup_address, "")
        self.assertIsNone(customer_only.cargo_quantity)

        ready = orders["Chilled dairy, palletised"]
        self.assertEqual(ready.status, "draft")
        self.assertTrue(ready.pickup_address and ready.delivery_address)
        self.assertIsNotNone(ready.cargo_quantity)

        confirmed = orders["Power tools and fixings"]
        self.assertEqual(confirmed.shipment.status, "awaiting_dispatch")
        self.assertEqual(
            confirmed.customer_name_at_confirmation, confirmed.customer.name
        )

        cancelled_draft = orders["Sterile dressings"]
        self.assertEqual(cancelled_draft.status, "cancelled")
        self.assertFalse(Shipment.objects.filter(order=cancelled_draft).exists())

        cancelled_confirmed = orders["Boxed dining furniture"]
        self.assertEqual(cancelled_confirmed.status, "cancelled")
        self.assertEqual(cancelled_confirmed.shipment.status, "cancelled")
        self.assertEqual(Shipment.objects.count(), 2)

    def test_application_services_generate_versions_and_audit_events(self):
        self.seed()
        company = self.company()
        archived = Customer.objects.get(company=company, code="DEMO-C006")
        self.assertEqual((archived.version, archived.is_active), (1, False))
        self.assertEqual(
            Customer.objects.get(company=company, code="DEMO-C001").version, 0
        )

        def events(action):
            return AccessEvent.objects.filter(company_id=company.id, action=action)

        self.assertEqual(events("customer_created").count(), 6)
        self.assertEqual(events("customer_updated").count(), 1)
        self.assertEqual(events("vehicle_created").count(), 4)
        self.assertEqual(events("driver_created").count(), 4)
        self.assertEqual(events("booking_created").count(), 5)
        self.assertEqual(events("booking_confirmed").count(), 2)
        self.assertEqual(events("booking_cancelled").count(), 2)
        admin = User.objects.get(username=ADMIN)
        self.assertFalse(
            events("booking_created").exclude(actor=admin).exists(),
        )
        cancelled = Order.objects.get(
            customer__company=company, cargo_description="Boxed dining furniture"
        )
        # Draft (0) -> confirmed (1) -> cancelled (2).
        self.assertEqual(cancelled.version, 2)

    def test_second_run_adds_nothing_and_preserves_edits_and_passwords(self):
        self.seed()
        customer = Customer.objects.get(company=self.company(), code="DEMO-C002")
        customer.name = "Renamed by an operator"
        customer.version += 1
        customer.save()
        admin = User.objects.get(username=ADMIN)
        dispatcher = User.objects.get(username=DISPATCHER)
        dispatcher.set_password(self.password + "-new")
        dispatcher.save()
        before = self.snapshot()
        hashes = {
            user.username: user.password
            for user in User.objects.filter(username__in=[ADMIN, DISPATCHER, FLEET])
        }

        text = self.seed(prompts=False)

        self.assertEqual(self.snapshot(), before)
        self.assertIn("Customers: 0 created, 6 existing", text)
        self.assertIn("Bookings: 0 created, 5 existing", text)
        self.assertNotIn("password set by you", text)
        customer.refresh_from_db()
        self.assertEqual(customer.name, "Renamed by an operator")
        for user in User.objects.filter(username__in=[ADMIN, DISPATCHER, FLEET]):
            self.assertEqual(user.password, hashes[user.username])
        admin.refresh_from_db()
        self.assertTrue(admin.check_password(self.password))

    def test_rerun_completes_missing_records_without_duplicating_others(self):
        self.seed()
        company = self.company()
        # With one scenario's marker absent, a rerun creates only that booking.
        AccessEvent.objects.filter(
            company_id=company.id, changes__scenario="draft_customer_only"
        ).delete()
        before = Order.objects.count()
        self.seed(prompts=False)
        self.assertEqual(Order.objects.count(), before + 1)
        self.assertEqual(Customer.objects.filter(company=company).count(), 6)

    def test_unrelated_company_slug_stops_before_writing(self):
        Company.objects.create(name="Someone Else", slug=SLUG)
        before = self.snapshot()
        with self.assertRaisesMessage(CommandError, "did not create"):
            self.seed(prompts=False)
        self.assertEqual(self.snapshot(), before)

    def test_existing_username_stops_before_prompting_or_writing(self):
        existing = member(
            Company.objects.create(name="Other", slug="other"), ADMIN, "dispatcher"
        )
        password_hash = existing.user.password
        before = self.snapshot()
        with self.assertRaisesMessage(CommandError, "already exists"):
            self.seed(prompts=False)
        self.assertEqual(self.snapshot(), before)
        existing.user.refresh_from_db()
        self.assertEqual(existing.user.password, password_hash)

        # A different demo username that is taken stops the run too.
        User.objects.filter(username=ADMIN).delete()
        User.objects.create_user(username=DISPATCHER, password=self.password)
        with self.assertRaisesMessage(CommandError, "already exists"):
            self.seed(prompts=False)
        self.assertFalse(Company.objects.filter(slug=SLUG).exists())

    def test_rerun_with_a_different_administrator_is_refused(self):
        self.seed()
        before = self.snapshot()
        with self.assertRaisesMessage(CommandError, "different administrator"):
            self.seed(prompts=False, admin="someone-else")
        self.assertEqual(self.snapshot(), before)

    def test_demo_username_from_an_unrelated_company_blocks_a_rerun(self):
        self.seed()
        User.objects.filter(username=FLEET).delete()
        member(Company.objects.create(name="Other", slug="other"), FLEET, "dispatcher")
        before = self.snapshot()
        with self.assertRaisesMessage(CommandError, "not a member"):
            self.seed(prompts=False)
        self.assertEqual(self.snapshot(), before)

    def test_failure_part_way_rolls_back_everything(self):
        before = self.snapshot()
        with patch(
            f"{COMMAND}.cancel_booking", side_effect=APIException("simulated failure")
        ):
            with self.assertRaisesMessage(CommandError, "simulated failure"):
                self.seed()
        self.assertEqual(self.snapshot(), before)
        # A clean retry then succeeds in full.
        self.seed()
        self.assertEqual(Order.objects.count(), 5)

    def test_invalid_or_mismatched_password_creates_nothing(self):
        before = self.snapshot()
        with patch(f"{COMMAND}.getpass", side_effect=["short-1A", "short-1A"]):
            with self.assertRaises(CommandError):
                call_command("seed_demo_data", company_slug=SLUG, admin_username=ADMIN)
        with patch(f"{COMMAND}.getpass", side_effect=[self.password, "different"]):
            with self.assertRaisesMessage(CommandError, "do not match"):
                call_command("seed_demo_data", company_slug=SLUG, admin_username=ADMIN)
        self.assertEqual(self.snapshot(), before)

    def test_demo_data_is_isolated_from_other_companies(self):
        other = Company.objects.create(name="Other Transport", slug="other-transport")
        outsider = member(other, "outsider", "company_admin")
        foreign_customer = Customer.objects.create(
            company=other, code="DEMO-C001", name="Foreign Customer"
        )
        self.seed()
        company = self.company()

        foreign_customer.refresh_from_db()
        self.assertEqual(
            (
                foreign_customer.name,
                foreign_customer.version,
                foreign_customer.is_active,
            ),
            ("Foreign Customer", 0, True),
        )
        self.assertEqual(Customer.objects.filter(company=other).count(), 1)
        self.assertEqual(Customer.objects.filter(company=company).count(), 6)
        self.assertFalse(Order.objects.filter(customer__company=other).exists())
        for model in (Vehicle, Driver):
            self.assertFalse(model.objects.filter(company=other).exists())
            self.assertEqual(model.objects.filter(company=company).count(), 4)
        self.assertFalse(
            AccessEvent.objects.filter(company_id=other.id, action="demo_seed").exists()
        )

        client = APIClient(enforce_csrf_checks=True)
        client.force_login(outsider.user)
        session = client.session
        session["membership_id"] = str(outsider.id)
        session.save()
        customers = client.get("/api/v1/customers/?status=all").json()
        self.assertEqual(
            [row["name"] for row in customers["results"]], ["Foreign Customer"]
        )
        for path in ("vehicles/?status=all", "drivers/?status=all", "orders/"):
            self.assertEqual(client.get("/api/v1/" + path).json()["count"], 0, path)

    def test_demo_administrator_sees_everything_through_frontend_apis(self):
        self.seed()
        client = APIClient(enforce_csrf_checks=True)
        token = client.get("/api/v1/auth/csrf/").json()["csrf_token"]
        login = client.post(
            "/api/v1/auth/login/",
            {"username": ADMIN, "password": self.password},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(login.status_code, 200)
        session = login.json()
        active = next(
            item
            for item in session["memberships"]
            if item["id"] == session["active_membership_id"]
        )
        self.assertEqual(active["company"]["name"], "Demo Roadways")
        self.assertEqual(
            [item["name"] for item in active["workspaces"]],
            ["Company administration", "Operations and dispatch", "Fleet"],
        )

        def get(path):
            response = client.get("/api/v1/" + path)
            self.assertEqual(response.status_code, 200, path)
            return response.json()

        self.assertEqual(get("customers/?status=all")["count"], 6)
        self.assertEqual(get("customers/?status=active")["count"], 5)
        self.assertEqual(get("customers/?status=archived")["count"], 1)
        self.assertEqual(get("vehicles/?status=all")["count"], 4)
        self.assertEqual(get("drivers/?status=all")["count"], 4)
        self.assertEqual(get("administration/members/")["count"], 3)

        bookings = get("orders/")
        self.assertEqual(bookings["count"], 5)
        self.assertEqual(
            sorted(
                (
                    (row["status"], (row["shipment"] or {}).get("status"))
                    for row in bookings["results"]
                ),
                key=str,
            ),
            [
                ("cancelled", "cancelled"),
                ("cancelled", None),
                ("confirmed", "awaiting_dispatch"),
                ("draft", None),
                ("draft", None),
            ],
        )
        for status, expected in [("draft", 2), ("confirmed", 1), ("cancelled", 2)]:
            self.assertEqual(get(f"orders/?status={status}")["count"], expected)
        detail = get(f"orders/{bookings['results'][0]['id']}/")
        self.assertEqual(detail["company_id"], str(self.company().id))

    def test_dispatcher_and_fleet_accounts_cannot_sign_in_until_a_password_is_set(
        self,
    ):
        self.seed()
        for username in (DISPATCHER, FLEET):
            client = APIClient(enforce_csrf_checks=True)
            token = client.get("/api/v1/auth/csrf/").json()["csrf_token"]
            response = client.post(
                "/api/v1/auth/login/",
                {"username": username, "password": self.password},
                format="json",
                HTTP_X_CSRFTOKEN=token,
            )
            self.assertEqual(response.status_code, 401)
