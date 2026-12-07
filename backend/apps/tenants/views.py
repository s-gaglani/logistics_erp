from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.accounts.views import PrivateResponseView
from apps.tenants.access import current_membership
from apps.tenants.models import Membership
from apps.tenants.serializers import (
    CompanyUpdate,
    MemberCreate,
    MemberOutput,
    MemberUpdate,
)
from apps.tenants.services import create_member, update_company, update_member


def company_output(company):
    return {
        "id": str(company.id),
        "name": company.name,
        "slug": company.slug,
        "version": company.version,
    }


class CompanyAdministration(PrivateResponseView):
    def get(self, request):
        member = current_membership(request, "company.update")
        return Response(company_output(member.company))

    def patch(self, request):
        current_membership(request, "company.update")
        data = CompanyUpdate(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(company_output(update_company(request, **data.validated_data)))


class MemberPagination(PageNumberPagination):
    page_size = 20


class MembersAdministration(PrivateResponseView):
    def get(self, request):
        actor = current_membership(request, "members.manage")
        members = (
            Membership.objects.filter(company_id=actor.company_id)
            .select_related("user")
            .prefetch_related("role_grants")
            .order_by("user__username", "pk")
        )
        search = request.query_params.get("search", "").strip()[:150]
        if search:
            members = members.filter(user__username__icontains=search)
        pagination = MemberPagination()
        page = pagination.paginate_queryset(members, request)
        response = pagination.get_paginated_response(MemberOutput(page, many=True).data)
        response.data["company_id"] = str(actor.company_id)
        return response

    def post(self, request):
        current_membership(request, "members.manage")
        data = MemberCreate(data=request.data)
        data.is_valid(raise_exception=True)
        member = create_member(request, **data.validated_data)
        return Response(MemberOutput(member).data, status=201)


class MemberAdministration(PrivateResponseView):
    def patch(self, request, member_id):
        current_membership(request, "members.manage")
        data = MemberUpdate(data=request.data)
        data.is_valid(raise_exception=True)
        member = update_member(request, member_id, **data.validated_data)
        return Response(MemberOutput(member).data)
