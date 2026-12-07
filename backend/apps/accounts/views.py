from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AccessEvent
from apps.accounts.services import session_data, sign_in, sign_out
from apps.tenants.access import (
    WORKSPACES,
    current_membership,
    describe_membership,
    memberships_for,
)


def csrf_failure(request, reason=""):
    return JsonResponse(
        {"detail": "Security token expired. Reload and try again."}, status=403
    )


class LoginInput(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(
        max_length=1024, trim_whitespace=False, write_only=True
    )


class CompanyInput(serializers.Serializer):
    membership_id = serializers.UUIDField()


@method_decorator(never_cache, name="dispatch")
class PrivateResponseView(APIView):
    pass


class CsrfView(PrivateResponseView):
    permission_classes = (AllowAny,)

    def get(self, request):
        return Response({"csrf_token": get_token(request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(PrivateResponseView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    def get_authenticate_header(self, request):
        return "Session"

    def post(self, request):
        serializer = LoginInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(sign_in(request, **serializer.validated_data))


class SessionView(PrivateResponseView):
    def get(self, request):
        return Response(session_data(request))


class LogoutView(PrivateResponseView):
    def post(self, request):
        sign_out(request)
        return Response(status=204)


class SelectCompanyView(PrivateResponseView):
    def post(self, request):
        serializer = CompanyInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        membership = (
            memberships_for(request.user)
            .filter(pk=serializer.validated_data["membership_id"])
            .first()
        )
        if membership is None:
            raise NotFound("Company membership unavailable.")
        with transaction.atomic():
            request.session.cycle_key()
            request.session["membership_id"] = str(membership.id)
            AccessEvent.objects.create(
                actor=request.user,
                company_id=membership.company_id,
                action="select_company",
            )
        return Response(session_data(request))


class CompanyView(PrivateResponseView):
    def get(self, request):
        membership = current_membership(request, "company.read")
        return Response(describe_membership(membership)["company"])


class WorkspaceView(PrivateResponseView):
    def get(self, request, workspace):
        if workspace not in WORKSPACES:
            raise NotFound("Workspace unavailable.")
        membership = current_membership(request, f"workspace.{workspace}")
        return Response(
            {
                "id": workspace,
                "name": WORKSPACES[workspace],
                "company": describe_membership(membership)["company"],
            }
        )
