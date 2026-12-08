from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from django.db import IntegrityError, connections, transaction
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.exceptions import APIException
from rest_framework.test import APIClient

from apps.accounts.models import AccessEvent
from apps.customers.models import Customer
from apps.orders.models import Order
from apps.orders.services import confirm_booking
from apps.shipments.models import Shipment
from apps.tenants.models import Company, RoleGrant
from apps.tenants.tests import member

BOOKINGS = "/api/v1/orders/"
CARGO = {
    "pickup_address": "Synthetic pickup, 12 Test Avenue",
    "delivery_address": "Synthetic delivery, 34 Test Road",
    "cargo_description": "Synthetic test crates",
    "cargo_quantity": "4.125",
    "cargo_unit": "crates",
}
FAST_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BookingApiTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(name="Alpha", slug="alpha")
        self.other_company = Company.objects.create(name="Beta", slug="beta")
        self.dispatcher = member(self.company, "dispatcher", "dispatcher")
        self.client = APIClient(enforce_csrf_checks=True)
        self.login(self.dispatcher)
        self.customer = Customer.objects.create(
            company=self.company, name="Pilot Customer", code="PILOT"
        )
        self.foreign_customer = Customer.objects.create(
            company=self.other_company, name="Foreign Customer", code="FOREIGN"
        )

    def login(self, actor):
        self.client.force_login(actor.user)
        session = self.client.session
        session["membership_id"] = str(actor.id)
        session.save()

    def send(self, body, *, suffix="", method="post"):
        token = self.client.get("/api/v1/auth/csrf/").json()["csrf_token"]
        return getattr(self.client, method)(
            BOOKINGS + suffix,
            {"expected_company_id": str(self.company.id), **body},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

    def create_draft(self):
        response = self.send({"customer_id": str(self.customer.id), **CARGO})
        self.assertEqual(response.status_code, 201, response.data)
        return response.json()

    def test_edit_confirm_and_cancel_preserve_the_historical_shipment(self):
        draft = self.create_draft()
        path = f"{draft['id']}/"
        self.assertEqual(draft["status"], "draft")
        self.assertIsNone(draft["shipment"])
        update = {
            **CARGO,
            "customer_id": str(self.customer.id),
            "cargo_quantity": "5.250",
            "version": draft["version"],
        }
        edited = self.send(update, suffix=path, method="patch")
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertEqual(
            self.send(update, suffix=path, method="patch").status_code, 409
        )

        confirmation = {
            "version": edited.json()["version"],
            "operation_id": str(uuid4()),
        }
        confirmed = self.send(confirmation, suffix=path + "confirm/")
        self.assertEqual(confirmed.status_code, 200, confirmed.data)
        receipt = confirmed.json()
        self.assertEqual(receipt["order_id"], draft["id"])
        self.assertEqual(receipt["company_id"], str(self.company.id))

        self.customer.name = "Renamed Pilot Customer"
        self.customer.save(update_fields=["name"])
        detail = self.client.get(BOOKINGS + path).json()
        self.assertEqual(detail["customer_name"], "Pilot Customer")
        self.assertEqual(detail["pickup_address"], CARGO["pickup_address"])
        self.assertEqual(detail["cargo_quantity"], "5.250")
        self.assertEqual(detail["status"], "confirmed")
        self.assertEqual(detail["shipment"]["id"], receipt["shipment_id"])
        self.assertEqual(detail["shipment"]["status"], "awaiting_dispatch")
        current_version = {"version": detail["version"]}
        self.assertEqual(
            self.send(
                {**update, **current_version}, suffix=path, method="patch"
            ).status_code,
            409,
        )

        cancelled = self.send(current_version, suffix=path + "cancel/")
        self.assertEqual(cancelled.status_code, 200, cancelled.data)
        self.assertEqual(cancelled.json()["status"], "cancelled")
        self.assertEqual(cancelled.json()["shipment"]["status"], "cancelled")

        replay = self.send(confirmation, suffix=path + "confirm/")
        self.assertEqual(replay.json(), receipt)
        conflict = self.send(
            {**confirmation, **current_version}, suffix=path + "confirm/"
        )
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(Shipment.objects.filter(order_id=draft["id"]).count(), 1)
        events = AccessEvent.objects.filter(target_id=draft["id"])
        self.assertCountEqual(
            events.values_list("action", flat=True),
            [
                "booking_created",
                "booking_updated",
                "booking_confirmed",
                "booking_cancelled",
            ],
        )
        self.assertNotIn(
            CARGO["pickup_address"], str(list(events.values_list("changes")))
        )
        self.assertNotIn("Pilot Customer", str(list(events.values_list("changes"))))

    def test_cancelling_a_draft_never_creates_a_shipment(self):
        draft = self.create_draft()
        path = f"{draft['id']}/"
        cancelled = self.send({"version": draft["version"]}, suffix=path + "cancel/")
        self.assertEqual(cancelled.status_code, 200)
        self.assertIsNone(cancelled.json()["shipment"])
        confirm = self.send(
            {"version": cancelled.json()["version"], "operation_id": str(uuid4())},
            suffix=path + "confirm/",
        )
        self.assertEqual(confirm.status_code, 409)
        self.assertFalse(Shipment.objects.exists())

    def test_scope_covers_list_details_references_and_writes(self):
        foreign = Order.objects.create(customer=self.foreign_customer, **CARGO)
        draft = self.create_draft()
        listing = self.client.get(BOOKINGS).json()
        self.assertEqual(listing["count"], 1)
        self.assertEqual(listing["results"][0]["id"], draft["id"])
        self.assertNotIn("pickup_address", listing["results"][0])

        path = f"{foreign.id}/"
        own_data = {**CARGO, "customer_id": str(self.customer.id)}
        self.assertEqual(self.client.get(BOOKINGS + path).status_code, 404)
        self.assertEqual(
            self.send(
                {**own_data, "version": 0}, suffix=path, method="patch"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.send(
                {"version": 0, "operation_id": str(uuid4())}, suffix=path + "confirm/"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.send({"version": 0}, suffix=path + "cancel/").status_code, 404
        )
        self.assertEqual(
            self.send(
                {**own_data, "customer_id": str(self.foreign_customer.id)}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.send(
                {**own_data, "expected_company_id": str(self.other_company.id)}
            ).status_code,
            409,
        )

    def test_input_validation_and_customer_archived_before_confirmation(self):
        data = {**CARGO, "customer_id": str(self.customer.id)}
        for invalid in (
            {"cargo_quantity": "0"},
            {"cargo_quantity": "NaN"},
            {"cargo_quantity": "1.0001"},
            {"pickup_address": "x" * 301},
            {"status": "confirmed"},
            {"version": 0},
        ):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.send({**data, **invalid}).status_code, 400)

        draft = self.create_draft()
        self.customer.is_active = False
        self.customer.save(update_fields=["is_active"])
        self.assertEqual(self.send(data).status_code, 400)
        response = self.send(
            {"version": draft["version"], "operation_id": str(uuid4())},
            suffix=f"{draft['id']}/confirm/",
        )
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIn("customer_id", response.data)
        self.assertFalse(Shipment.objects.exists())
        self.assertEqual(Order.objects.get(pk=draft["id"]).status, Order.Status.DRAFT)

    def test_customer_only_draft_can_be_completed_in_stages(self):
        customer = {"customer_id": str(self.customer.id)}
        self.assertEqual(self.send({}).status_code, 400)
        draft = self.send(customer)
        self.assertEqual(draft.status_code, 201, draft.data)
        path = f"{draft.json()['id']}/"
        self.assertIsNone(draft.json()["cargo_quantity"])
        self.assertEqual(draft.json()["pickup_address"], "")
        action = {"operation_id": str(uuid4()), "version": 0}
        rejected = self.send(action, suffix=path + "confirm/")
        self.assertEqual(rejected.status_code, 400)
        self.assertEqual(set(rejected.json()), set(CARGO))
        self.assertFalse(Shipment.objects.exists())
        self.assertFalse(
            AccessEvent.objects.filter(action="booking_confirmed").exists()
        )
        self.assertEqual(self.client.get(BOOKINGS + path).json()["version"], 0)

        def edit(version, **values):
            result = self.send(
                {**customer, "version": version, **values}, suffix=path, method="patch"
            )
            self.assertEqual(result.status_code, 200, result.data)
            return result.json()

        edit(0, **CARGO)
        cleared = edit(1, cargo_quantity=None, delivery_address="  ")
        self.assertEqual(cleared["pickup_address"], CARGO["pickup_address"])
        self.assertEqual(cleared["delivery_address"], "")
        rejected = self.send({**action, "version": 2}, suffix=path + "confirm/")
        self.assertEqual(set(rejected.json()), {"delivery_address", "cargo_quantity"})
        edit(2, cargo_quantity="2", delivery_address=CARGO["delivery_address"])
        receipt = self.send({**action, "version": 3}, suffix=path + "confirm/")
        self.assertEqual(receipt.status_code, 200, receipt.data)
        self.assertEqual(Shipment.objects.count(), 1)

    def test_database_requires_details_for_confirmation_and_accepts_cancelled_drafts(
        self,
    ):
        draft = Order.objects.create(customer=self.customer)
        for missing in ({"cargo_quantity": None}, {"delivery_address": "  "}):
            with (
                self.subTest(missing=missing),
                self.assertRaises(IntegrityError),
                transaction.atomic(),
            ):
                Order.objects.filter(pk=draft.pk).update(
                    **{**CARGO, **missing}, status="confirmed"
                )
        result = self.send({"version": 0}, suffix=f"{draft.pk}/cancel/")
        self.assertEqual(result.status_code, 200)
        self.assertIsNone(result.json()["shipment"])

    def test_filter_and_page_results(self):
        Order.objects.bulk_create(
            [Order(customer=self.customer, **CARGO) for _ in range(21)]
        )
        first = self.client.get(
            BOOKINGS, {"search": "test crates", "status": "draft"}
        ).json()
        self.assertEqual(first["count"], 21)
        self.assertEqual(len(first["results"]), 20)
        self.assertTrue(first["next"])
        second = self.client.get(BOOKINGS, {"search": "PILOT", "page": 2}).json()
        self.assertEqual(len(second["results"]), 1)
        self.assertNotIn(
            second["results"][0]["id"], {row["id"] for row in first["results"]}
        )
        self.assertEqual(
            self.client.get(BOOKINGS, {"status": "confirmed"}).json()["count"], 0
        )

    def test_csrf_and_permission_checks_on_booking_actions(self):
        self.assertEqual(APIClient().get(BOOKINGS).status_code, 401)
        data = {"customer_id": str(self.customer.id), **CARGO}
        draft = self.create_draft()
        action = f"{draft['id']}/confirm/"
        context = {"expected_company_id": str(self.company.id)}
        confirmation = {"version": draft["version"], "operation_id": str(uuid4())}
        self.assertEqual(
            self.client.post(
                BOOKINGS + action, {**context, **confirmation}, format="json"
            ).status_code,
            403,
        )

        fleet = member(self.company, "fleet-user", "fleet_manager")
        fleet.user.is_staff = True
        fleet.user.is_superuser = True
        fleet.user.save(update_fields=["is_staff", "is_superuser"])
        self.login(fleet)
        self.assertEqual(self.client.get(BOOKINGS).status_code, 403)
        self.assertEqual(self.send(data).status_code, 403)
        self.assertEqual(self.send(confirmation, suffix=action).status_code, 403)
        self.assertEqual(
            self.send({"version": 0}, suffix=f"{draft['id']}/cancel/").status_code, 403
        )

        self.login(self.dispatcher)
        RoleGrant.objects.filter(membership=self.dispatcher).delete()
        self.assertEqual(self.send(confirmation, suffix=action).status_code, 403)

    def test_audit_failure_rolls_back_confirmation_and_shipment(self):
        draft = self.create_draft()
        with (
            patch(
                "apps.orders.services.record_access_event",
                side_effect=IntegrityError("synthetic audit failure"),
            ),
            self.assertRaisesMessage(IntegrityError, "synthetic audit failure"),
        ):
            self.send(
                {"version": draft["version"], "operation_id": str(uuid4())},
                suffix=f"{draft['id']}/confirm/",
            )
        order = Order.objects.get(pk=draft["id"])
        self.assertEqual(order.version, draft["version"])
        self.assertEqual(order.status, Order.Status.DRAFT)
        self.assertFalse(Shipment.objects.exists())
        self.assertFalse(
            AccessEvent.objects.filter(action="booking_confirmed").exists()
        )


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class BookingConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.company = Company.objects.create(name="Pilot", slug="pilot")
        self.dispatcher = member(self.company, "dispatcher", "dispatcher")
        customer = Customer.objects.create(
            company=self.company, code="PILOT", name="Pilot"
        )
        self.order = Order.objects.create(customer=customer, **CARGO)

    def compete(self, operation_ids):
        barrier = Barrier(2, timeout=10)

        def worker(operation_id):
            request = SimpleNamespace(
                user=self.dispatcher.user,
                session={"membership_id": str(self.dispatcher.id)},
            )
            try:
                barrier.wait()
                shipment = confirm_booking(
                    request,
                    self.order.id,
                    expected_company_id=self.company.id,
                    version=self.order.version,
                    operation_id=operation_id,
                )
                return shipment.id
            except APIException as error:
                return error.status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(worker, operation_ids))
        shipment = Shipment.objects.get(order=self.order)
        self.assertEqual(
            AccessEvent.objects.filter(action="booking_confirmed").count(), 1
        )
        return results, shipment.id

    def test_retry_in_parallel_returns_one_shipment(self):
        key = uuid4()
        results, shipment_id = self.compete((key, key))
        self.assertEqual(results, [shipment_id, shipment_id])

    def test_distinct_confirmations_allow_one_writer(self):
        results, shipment_id = self.compete((uuid4(), uuid4()))
        self.assertCountEqual(results, [shipment_id, 409])
