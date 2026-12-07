from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from types import SimpleNamespace

from django.db import connections
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.exceptions import APIException
from rest_framework.test import APIClient

from apps.accounts.models import AccessEvent, User
from apps.tenants.models import Company, Membership, RoleGrant
from apps.tenants.services import update_member


def member(company, username, role):
    user = User.objects.create_user(username=username, password="Synthetic-test-702!")
    membership = Membership.objects.create(company=company, user=user)
    RoleGrant.objects.create(membership=membership, role=role)
    return membership


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class AdministrationTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(name="Alpha", slug="alpha")
        self.other_company = Company.objects.create(name="Beta", slug="beta")
        self.admin = member(self.company, "admin", "company_admin")
        self.dispatcher = member(self.company, "dispatcher", "dispatcher")
        self.foreign = member(self.other_company, "foreign", "company_admin")
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.admin.user)
        session = self.client.session
        session["membership_id"] = str(self.admin.id)
        session.save()

    def write(self, path, data, method="patch"):
        token = self.client.get("/api/v1/auth/csrf/").json()["csrf_token"]
        return getattr(self.client, method)(
            "/api/v1/administration/" + path,
            {"expected_company_id": str(self.company.id), **data},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

    def update(self, target, **overrides):
        return self.write(
            f"members/{target.id}/",
            {
                "version": 0,
                "is_active": True,
                "roles": ["fleet_manager"],
                **overrides,
            },
        )

    def test_company_name_update_is_versioned_and_audited(self):
        response = self.write("company/", {"version": 0, "name": "Renamed"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["version"], 1)
        self.assertEqual(AccessEvent.objects.get().changes["name"]["before"], "Alpha")
        self.assertEqual(
            self.write("company/", {"version": 0, "name": "Stale"}).status_code, 409
        )
        self.company.refresh_from_db()
        self.assertEqual(self.company.name, "Renamed")

    def test_company_switch_conflict_rejects_write(self):
        response = self.write(
            "company/",
            {
                "version": 0,
                "name": "Wrong",
                "expected_company_id": str(self.other_company.id),
            },
        )
        self.assertEqual(response.status_code, 409)

    def test_members_list_is_scoped_and_searchable(self):
        data = self.client.get("/api/v1/administration/members/").json()
        self.assertEqual(data["count"], 2)
        self.assertNotIn("foreign", [row["username"] for row in data["results"]])
        result = self.client.get(
            "/api/v1/administration/members/?search=dispatch"
        ).json()
        self.assertEqual(result["count"], 1)

    def test_dispatcher_cannot_manage_company_or_members(self):
        self.client.force_login(self.dispatcher.user)
        session = self.client.session
        session["membership_id"] = str(self.dispatcher.id)
        session.save()
        for path in ["company/", "members/"]:
            self.assertEqual(
                self.client.get("/api/v1/administration/" + path).status_code, 403
            )
        self.assertEqual(self.update(self.dispatcher).status_code, 403)

    def test_foreign_member_is_not_editable(self):
        self.assertEqual(self.update(self.foreign).status_code, 404)

    def test_member_update_changes_roles_and_preserves_global_account(self):
        Membership.objects.create(user=self.dispatcher.user, company=self.other_company)
        response = self.update(self.dispatcher, is_active=False)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["roles"], ["fleet_manager"])
        self.assertTrue(User.objects.get(pk=self.dispatcher.user_id).is_active)
        self.assertTrue(
            Membership.objects.get(
                user=self.dispatcher.user, company=self.other_company
            ).is_active
        )
        self.assertEqual(self.update(self.dispatcher).status_code, 409)

    def test_last_administrator_cannot_be_removed(self):
        self.assertEqual(self.update(self.admin).status_code, 409)
        self.assertEqual(
            self.update(
                self.admin, roles=["company_admin"], is_active=False
            ).status_code,
            409,
        )
        self.assertFalse(AccessEvent.objects.exists())

    def test_self_demotion_allowed_when_another_admin_remains(self):
        RoleGrant.objects.create(membership=self.dispatcher, role="company_admin")
        self.assertEqual(self.update(self.admin).status_code, 200)
        self.assertEqual(
            self.client.get("/api/v1/administration/members/").status_code, 403
        )

    def test_create_user_hashes_password_and_audits_without_secrets(self):
        response = self.write(
            "members/",
            {
                "username": "new-member",
                "password": "Synthetic-new-password-987!",
                "roles": ["dispatcher"],
                "is_superuser": True,
            },
            "post",
        )
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username="new-member")
        self.assertTrue(user.check_password("Synthetic-new-password-987!"))
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_staff)
        self.assertNotIn("password", str(AccessEvent.objects.get().changes))

    def test_existing_account_cannot_be_taken_over(self):
        response = self.write(
            "members/",
            {
                "username": "foreign",
                "password": "Synthetic-new-password-987!",
                "roles": ["dispatcher"],
            },
            "post",
        )
        self.assertEqual(response.status_code, 400)
        self.assertTrue(
            User.objects.get(pk=self.foreign.user_id).check_password(
                "Synthetic-test-702!"
            )
        )
        self.assertFalse(
            Membership.objects.filter(
                user=self.foreign.user, company=self.company
            ).exists()
        )

    def test_password_and_roles_validation(self):
        response = self.write(
            "members/",
            {
                "username": "weak",
                "password": "weak",
                "roles": ["dispatcher"],
            },
            "post",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.json())
        self.assertFalse(User.objects.filter(username="weak").exists())
        self.assertEqual(
            self.update(self.dispatcher, roles=["platform_admin"]).status_code, 400
        )
        self.assertEqual(self.update(self.dispatcher, roles=[]).status_code, 400)

    def test_mutation_requires_csrf(self):
        self.assertEqual(
            self.client.patch(
                "/api/v1/administration/company/", {"name": "Wrong"}, format="json"
            ).status_code,
            403,
        )


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class ConcurrentAdministrationTests(TransactionTestCase):
    def test_competing_admin_revocations_keep_an_authorized_administrator(self):
        company = Company.objects.create(name="Concurrent", slug="concurrent")
        first = member(company, "first", "company_admin")
        second = member(company, "second", "company_admin")
        barrier = Barrier(2)

        def revoke(actor, target):
            try:
                request = SimpleNamespace(
                    user=User.objects.get(pk=actor.user_id),
                    session={"membership_id": str(actor.id)},
                )
                barrier.wait(timeout=10)
                update_member(
                    request, target.id, company.id, 0, False, ["company_admin"]
                )
                return 200
            except APIException as error:
                return error.status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(
                executor.map(
                    lambda pair: revoke(*pair), [(first, second), (second, first)]
                )
            )
        self.assertEqual(sorted(results), [200, 403])
        self.assertEqual(
            Membership.objects.filter(company=company, is_active=True).count(), 1
        )
