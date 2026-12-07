from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from types import SimpleNamespace

from django.db import IntegrityError, connections, transaction
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.exceptions import APIException
from rest_framework.test import APIClient

from apps.accounts.models import AccessEvent
from apps.customers.models import Customer
from apps.customers.services import save_customer
from apps.drivers.models import Driver
from apps.drivers.services import save_driver
from apps.fleet.models import Vehicle
from apps.fleet.services import save_vehicle
from apps.tenants.models import Company, RoleGrant
from apps.tenants.tests import member


class DirectoryCases:
    def setUp(self):
        self.company = Company.objects.create(name="Alpha", slug="alpha")
        self.other_company = Company.objects.create(name="Beta", slug="beta")
        self.admin = member(self.company, "admin", "company_admin")
        self.dispatcher = member(self.company, "dispatcher", "dispatcher")
        self.fleet = member(self.company, "fleet", "fleet_manager")
        self.client = APIClient(enforce_csrf_checks=True)
        self.login(self.admin)
        self.record = self.model.objects.create(
            company=self.company, code="SAMPLE-01", name="Synthetic sample"
        )
        self.foreign = self.model.objects.create(
            company=self.other_company, code="OTHER", name="Other company"
        )
        self.data = {
            "code": "NEW-01",
            "name": "New sample",
            "is_active": True,
            **self.extra,
        }

    def login(self, actor):
        self.client.force_login(actor.user)
        session = self.client.session
        session["membership_id"] = str(actor.id)
        session.save()

    def write(self, data, record_id=None):
        token = self.client.get("/api/v1/auth/csrf/").json()["csrf_token"]
        return getattr(self.client, "patch" if record_id else "post")(
            self.path + (f"{record_id}/" if record_id else ""),
            {"expected_company_id": str(self.company.id), **data},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

    def test_create_normalizes_identifier_and_does_not_audit_contact_data(self):
        result = self.write({**self.data, "code": "  new-01  "})
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(result.data["code"], "NEW-01")
        self.assertEqual(result.data["company_id"], str(self.company.id))
        self.assertEqual(result.data["version"], 0)
        event = AccessEvent.objects.get()
        self.assertEqual(event.target_id, self.model.objects.get(code="NEW-01").id)
        self.assertNotIn("New sample", str(event.changes))
        self.assertNotIn("example.test", str(event.changes))
        self.assertEqual(event.company_id, self.company.id)
        self.assertIn("no-store", result["Cache-Control"])

    def test_list_detail_search_and_pagination_are_scoped(self):
        for index in range(22):
            self.model.objects.create(
                company=self.company, code=f"BULK-{index}", name=f"Bulk {index:02}"
            )
        result = self.client.get(self.path)
        self.assertEqual(result.data["count"], 23)
        self.assertEqual(len(result.data["results"]), 20)
        self.assertIsNotNone(result.data["next"])
        second = self.client.get(self.path, {"page": 2})
        self.assertEqual(len(second.data["results"]), 3)
        self.assertTrue(
            all(
                row["company_id"] == str(self.company.id)
                for row in second.data["results"]
            )
        )
        for search in ["sample", "SAMPLE-01"]:
            found = self.client.get(self.path, {"search": search})
            self.assertEqual(found.data["count"], 1)
        self.assertEqual(
            self.client.get(self.path + f"{self.record.id}/").status_code, 200
        )
        self.assertEqual(
            self.client.get(self.path + f"{self.foreign.id}/").status_code, 404
        )
        self.assertEqual(self.client.get(self.path, {"page": 1000}).status_code, 404)
        self.assertEqual(
            self.client.get(self.path, {"status": "unknown"}).status_code, 400
        )
        self.assertEqual(
            self.client.get(self.path, {"search": "x" * 161}).status_code, 400
        )

    def test_versioned_archive_and_restore(self):
        result = self.write(
            {**self.data, "version": 0, "is_active": False}, self.record.id
        )
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data["version"], 1)
        self.assertEqual(self.client.get(self.path).data["count"], 0)
        self.assertEqual(
            self.client.get(self.path, {"status": "archived"}).data["count"], 1
        )
        self.assertEqual(self.client.get(self.path, {"status": "all"}).data["count"], 1)
        stale = self.write({**self.data, "version": 0}, self.record.id)
        self.assertEqual(stale.status_code, 409)
        restored = self.write({**self.data, "version": 1}, self.record.id)
        self.assertEqual(restored.status_code, 200)
        self.assertEqual(self.client.get(self.path).data["count"], 1)
        self.assertEqual(AccessEvent.objects.count(), 2)

    def test_cross_company_and_stale_company_writes_are_rejected(self):
        result = self.write({**self.data, "version": 0}, self.foreign.id)
        self.assertEqual(result.status_code, 404)
        result = self.write(
            {**self.data, "expected_company_id": str(self.other_company.id)}
        )
        self.assertEqual(result.status_code, 409)
        self.assertFalse(AccessEvent.objects.exists())
        self.foreign.refresh_from_db()
        self.assertEqual(self.foreign.name, "Other company")

    def test_duplicate_identifier_is_company_scoped_and_retained_when_archived(self):
        self.assertEqual(
            self.write({**self.data, "code": "sample-01"}).status_code, 400
        )
        self.record.is_active = False
        self.record.save()
        self.assertEqual(
            self.write({**self.data, "code": "sample-01"}).status_code, 400
        )
        self.assertEqual(self.write({**self.data, "code": "OTHER"}).status_code, 201)
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.model.objects.create(
                company=self.company, code="sAmPlE-01", name="Duplicate"
            )

    def test_duplicate_edit_preserves_record_and_audit(self):
        second = self.model.objects.create(
            company=self.company, code="SECOND", name="Unchanged"
        )
        response = self.write(
            {**self.data, "code": self.record.code, "version": 0}, second.id
        )
        self.assertEqual(response.status_code, 400)
        second.refresh_from_db()
        self.assertEqual(second.name, "Unchanged")
        self.assertEqual(second.version, 0)
        self.assertFalse(AccessEvent.objects.exists())

    def test_invalid_input_and_untrusted_fields(self):
        for change in [
            {"code": ""},
            {"name": " "},
            {"code": "x" * 41},
            {"code": "<script>"},
            {"version": 0},
            {"company_id": str(self.other_company.id)},
            {"id": str(self.foreign.id)},
        ]:
            with self.subTest(change=change):
                self.assertEqual(self.write({**self.data, **change}).status_code, 400)
        self.assertEqual(self.write(self.data, self.record.id).status_code, 400)
        if "email" in self.extra:
            self.assertEqual(
                self.write({**self.data, "email": "invalid"}).status_code, 400
            )
        if "phone" in self.extra:
            self.assertEqual(
                self.write({**self.data, "phone": "<script>"}).status_code, 400
            )
        self.assertFalse(AccessEvent.objects.exists())

    def test_role_matrix_and_revocation(self):
        for actor, read, write in [
            (self.dispatcher, True, self.path == "/api/v1/customers/"),
            (
                self.fleet,
                self.path != "/api/v1/customers/",
                self.path != "/api/v1/customers/",
            ),
        ]:
            self.login(actor)
            self.assertEqual(
                self.client.get(self.path).status_code, 200 if read else 403
            )
            response = self.write({**self.data, "code": actor.user.username})
            self.assertEqual(response.status_code, 201 if write else 403)
        self.login(self.admin)
        RoleGrant.objects.filter(membership=self.admin).delete()
        self.assertEqual(self.write(self.data).status_code, 403)
        self.assertEqual(self.client.get(self.path).status_code, 403)

    def test_inactive_membership_company_and_platform_flags_do_not_bypass_scope(self):
        self.admin.user.is_staff = True
        self.admin.user.is_superuser = True
        self.admin.user.save()
        self.admin.is_active = False
        self.admin.save()
        self.assertEqual(self.client.get(self.path).status_code, 403)
        self.assertEqual(self.write(self.data).status_code, 403)
        self.admin.is_active = True
        self.admin.save()
        self.company.is_active = False
        self.company.save()
        self.assertEqual(self.client.get(self.path).status_code, 403)

    def test_auth_csrf_and_unsupported_methods(self):
        self.assertEqual(
            self.client.post(self.path, self.data, format="json").status_code, 403
        )
        token = self.client.get("/api/v1/auth/csrf/").data["csrf_token"]
        self.assertEqual(
            self.client.delete(
                self.path + f"{self.record.id}/", HTTP_X_CSRFTOKEN=token
            ).status_code,
            405,
        )
        self.client.logout()
        self.assertEqual(self.client.get(self.path).status_code, 401)
        self.assertEqual(
            self.client.post(self.path, self.data, format="json").status_code, 401
        )


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class CustomerDirectoryTests(DirectoryCases, TestCase):
    model = Customer
    path = "/api/v1/customers/"
    extra = {
        "contact_name": "Synthetic contact",
        "email": "synthetic@example.test",
        "phone": "+1 555 0100",
    }


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class VehicleDirectoryTests(DirectoryCases, TestCase):
    model = Vehicle
    path = "/api/v1/vehicles/"
    extra = {}


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class DriverDirectoryTests(DirectoryCases, TestCase):
    model = Driver
    path = "/api/v1/drivers/"
    extra = {"phone": "+1 555 0100"}


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class ConcurrentDirectoryTests(TransactionTestCase):
    def test_competing_updates_allow_one_writer(self):
        for model, save in [
            (Customer, save_customer),
            (Vehicle, save_vehicle),
            (Driver, save_driver),
        ]:
            with self.subTest(model=model):
                company = Company.objects.create(
                    name=model.__name__, slug=model.__name__.lower()
                )
                actor = member(company, model.__name__, "company_admin")
                record = model.objects.create(
                    company=company, code="RACE", name="Original"
                )
                barrier = Barrier(2)

                def update(name):
                    try:
                        request = SimpleNamespace(
                            user=actor.user, session={"membership_id": str(actor.id)}
                        )
                        barrier.wait(timeout=10)
                        save(
                            request,
                            {
                                "expected_company_id": company.id,
                                "version": 0,
                                "name": name,
                            },
                            record.id,
                        )
                        return 200
                    except APIException as error:
                        return error.status_code
                    finally:
                        connections.close_all()

                with ThreadPoolExecutor(max_workers=2) as executor:
                    results = list(executor.map(update, ["First edit", "Second edit"]))
                self.assertEqual(sorted(results), [200, 409])
                record.refresh_from_db()
                self.assertEqual(record.version, 1)
                self.assertEqual(
                    AccessEvent.objects.filter(target_id=record.id).count(), 1
                )

    def test_competing_duplicate_creates_allow_one_record(self):
        company = Company.objects.create(name="Concurrent create", slug="create")
        actor = member(company, "creator", "company_admin")
        barrier = Barrier(2)

        def create(_):
            try:
                request = SimpleNamespace(
                    user=actor.user, session={"membership_id": str(actor.id)}
                )
                barrier.wait(timeout=10)
                save_customer(
                    request,
                    {
                        "expected_company_id": company.id,
                        "code": "ONE",
                        "name": "Synthetic",
                    },
                )
                return 201
            except APIException as error:
                return error.status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(create, range(2)))
        self.assertEqual(sorted(results), [201, 400])
        self.assertEqual(Customer.objects.count(), 1)
        self.assertEqual(AccessEvent.objects.count(), 1)
