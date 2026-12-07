from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import AccessEvent, LoginBucket
from apps.tenants.models import Company, Membership, RoleGrant


@override_settings(
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    SESSION_COOKIE_SECURE=False,
    CSRF_COOKIE_SECURE=False,
)
class AccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(
            username="dispatcher", password="Synthetic-test-password"
        )
        cls.other = get_user_model().objects.create_user(
            username="other", password="Synthetic-test-password"
        )
        cls.company = Company.objects.create(name="Test Transport", slug="test")
        cls.foreign_company = Company.objects.create(
            name="Other Transport", slug="other"
        )
        cls.membership = Membership.objects.create(user=cls.user, company=cls.company)
        cls.foreign = Membership.objects.create(
            user=cls.other, company=cls.foreign_company
        )
        RoleGrant.objects.create(membership=cls.membership, role="dispatcher")
        RoleGrant.objects.create(membership=cls.foreign, role="company_admin")

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)

    def post(self, path, data=None):
        csrf = self.client.get("/api/v1/auth/csrf/").json()["csrf_token"]
        return self.client.post(
            "/api/v1/" + path, data or {}, format="json", HTTP_X_CSRFTOKEN=csrf
        )

    def login(self):
        return self.post(
            "auth/login/",
            {"username": "dispatcher", "password": "Synthetic-test-password"},
        )

    def test_login_requires_csrf_even_for_anonymous_requests(self):
        response = self.client.post(
            "/api/v1/auth/login/",
            {"username": "dispatcher", "password": "Synthetic-test-password"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_sign_in_lists_only_active_owned_memberships(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(
            [item["id"] for item in data["memberships"]], [str(self.membership.id)]
        )
        self.assertEqual(data["active_membership_id"], str(self.membership.id))
        self.assertEqual(
            data["memberships"][0]["workspaces"],
            [{"id": "operations", "name": "Operations and dispatch"}],
        )
        self.assertIn("no-store", response["Cache-Control"])
        self.assertTrue(response.cookies["sessionid"]["httponly"])
        self.assertEqual(response.cookies["sessionid"]["samesite"], "Lax")
        self.assertEqual(AccessEvent.objects.get().action, "sign_in")

    def test_invalid_credentials_are_generic(self):
        response = self.post("auth/login/", {"username": "unknown", "password": "bad"})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.json()["detail"], "The username or password is incorrect."
        )

    def test_company_and_workspace_require_authentication(self):
        for path in ["auth/session/", "company/", "workspaces/operations/"]:
            with self.subTest(path=path):
                self.assertEqual(self.client.get("/api/v1/" + path).status_code, 401)

    def test_foreign_membership_is_rejected_and_session_preserved(self):
        self.login()
        response = self.post("auth/company/", {"membership_id": str(self.foreign.id)})
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            self.client.get("/api/v1/company/").json()["id"], str(self.company.id)
        )

    def test_direct_workspace_url_enforces_role(self):
        self.login()
        self.assertEqual(self.client.get("/api/v1/workspaces/fleet/").status_code, 403)
        self.assertEqual(
            self.client.get("/api/v1/workspaces/operations/").status_code, 200
        )
        self.assertEqual(
            self.client.get("/api/v1/workspaces/missing/").status_code, 404
        )

    def test_company_switch_rotates_session_and_reloads_roles(self):
        second = Membership.objects.create(user=self.user, company=self.foreign_company)
        RoleGrant.objects.create(membership=second, role="fleet_manager")
        self.login()
        previous = self.client.cookies["sessionid"].value
        response = self.post("auth/company/", {"membership_id": str(second.id)})
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(previous, self.client.cookies["sessionid"].value)
        self.assertEqual(
            self.client.get("/api/v1/company/").json()["id"],
            str(self.foreign_company.id),
        )
        self.assertEqual(
            self.client.get("/api/v1/workspaces/operations/").status_code, 403
        )
        self.assertEqual(self.client.get("/api/v1/workspaces/fleet/").status_code, 200)

    def test_membership_revocation_takes_effect_immediately(self):
        self.login()
        self.membership.is_active = False
        self.membership.save()
        self.assertEqual(self.client.get("/api/v1/company/").status_code, 403)
        self.assertEqual(
            self.client.get("/api/v1/auth/session/").json()["memberships"], []
        )

    def test_company_deactivation_takes_effect_immediately(self):
        self.login()
        self.company.is_active = False
        self.company.save()
        self.assertEqual(self.client.get("/api/v1/company/").status_code, 403)

    def test_role_removal_takes_effect_immediately(self):
        self.login()
        self.membership.role_grants.all().delete()
        self.assertEqual(
            self.client.get("/api/v1/workspaces/operations/").status_code, 403
        )

    def test_inactive_user_cannot_sign_in(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.login().status_code, 401)

    def test_platform_superuser_has_no_implicit_company_access(self):
        self.user.is_superuser = True
        self.user.save()
        self.membership.delete()
        self.login()
        self.assertEqual(self.client.get("/api/v1/company/").status_code, 403)

    def test_logout_requires_csrf_and_revokes_old_cookie(self):
        self.login()
        cookie = self.client.cookies["sessionid"].value
        self.assertEqual(
            self.client.post("/api/v1/auth/logout/", {}, format="json").status_code, 403
        )
        self.assertEqual(self.post("auth/logout/").status_code, 204)
        self.client.cookies["sessionid"] = cookie
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)

    def test_login_limits_and_expiry(self):
        for _ in range(10):
            response = self.post(
                "auth/login/", {"username": "unknown", "password": "bad"}
            )
            self.assertEqual(response.status_code, 401)
        self.assertEqual(
            self.post(
                "auth/login/", {"username": "unknown", "password": "bad"}
            ).status_code,
            429,
        )
        LoginBucket.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(
            self.post(
                "auth/login/", {"username": "unknown", "password": "bad"}
            ).status_code,
            401,
        )

    def test_multiple_roles_union_workspaces_without_duplicates(self):
        RoleGrant.objects.create(membership=self.membership, role="fleet_manager")
        data = self.login().json()
        self.assertEqual(
            [item["id"] for item in data["memberships"][0]["workspaces"]],
            ["operations", "fleet"],
        )

    def test_database_rejects_invalid_or_duplicate_role(self):
        for role in ["dispatcher", "platform_admin"]:
            with (
                self.subTest(role=role),
                self.assertRaises(IntegrityError),
                transaction.atomic(),
            ):
                RoleGrant.objects.create(membership=self.membership, role=role)

    def test_database_rejects_duplicate_membership(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Membership.objects.create(user=self.user, company=self.company)

    def test_bootstrap_creates_company_admin_without_platform_privileges(self):
        with patch(
            "apps.tenants.management.commands.bootstrap_company.getpass",
            return_value="Synthetic-strong-password-702!",
        ):
            call_command(
                "bootstrap_company",
                company="New Transport",
                slug="new",
                username="newadmin",
            )
        user = get_user_model().objects.get(username="newadmin")
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_staff)
        self.assertTrue(user.check_password("Synthetic-strong-password-702!"))
        self.assertEqual(
            RoleGrant.objects.get(membership__user=user).role, "company_admin"
        )

    def test_deactivating_user_revokes_existing_session(self):
        self.login()
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)

    def test_authenticated_readiness_uses_real_database(self):
        self.login()
        response = self.client.get("/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"database": "available"})

    def test_untrusted_origin_cannot_sign_in(self):
        token = self.client.get("/api/v1/auth/csrf/").json()["csrf_token"]
        response = self.client.post(
            "/api/v1/auth/login/",
            {"username": "dispatcher", "password": "Synthetic-test-password"},
            format="json",
            HTTP_X_CSRFTOKEN=token,
            HTTP_ORIGIN="https://untrusted.example",
        )
        self.assertEqual(response.status_code, 403)

    def test_bootstrap_mismatch_creates_no_records(self):
        from django.core.management.base import CommandError

        with (
            patch(
                "apps.tenants.management.commands.bootstrap_company.getpass",
                side_effect=["Synthetic-strong-password-702!", "different"],
            ),
            self.assertRaises(CommandError),
        ):
            call_command(
                "bootstrap_company",
                company="Cancelled",
                slug="cancelled",
                username="cancelled",
            )
        self.assertFalse(Company.objects.filter(slug="cancelled").exists())
        self.assertFalse(get_user_model().objects.filter(username="cancelled").exists())
