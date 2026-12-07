from django.db import transaction
from rest_framework.exceptions import APIException, NotFound

from apps.accounts.services import create_account, record_access_event
from apps.tenants.access import current_membership
from apps.tenants.models import Company, Membership, RoleGrant


class Conflict(APIException):
    status_code = 409
    default_detail = "This record changed. Reload before saving."


def lock_company(request, expected_company_id, permission):
    actor = current_membership(request, permission)
    if actor.company_id != expected_company_id:
        raise Conflict("Your active company changed. Reload before saving.")
    company = Company.objects.select_for_update().get(pk=actor.company_id)
    actor = current_membership(request, permission)
    return company, actor


@transaction.atomic
def update_company(request, expected_company_id, version, name):
    company, actor = lock_company(request, expected_company_id, "company.update")
    if company.version != version:
        raise Conflict()
    previous = company.name
    company.name = name
    company.version += 1
    company.save(update_fields=["name", "version"])
    record_access_event(
        request.user,
        company.id,
        "company_updated",
        company.id,
        {"name": {"before": previous, "after": name}},
    )
    return company


@transaction.atomic
def create_member(request, expected_company_id, username, password, roles):
    company, actor = lock_company(request, expected_company_id, "members.manage")
    user = create_account(username, password)
    member = Membership.objects.create(company=company, user=user)
    roles = sorted(set(roles))
    RoleGrant.objects.bulk_create(
        [RoleGrant(membership=member, role=role) for role in roles]
    )
    record_access_event(
        request.user,
        company.id,
        "member_created",
        member.id,
        {"roles": roles, "is_active": True},
    )
    return member


@transaction.atomic
def update_member(request, member_id, expected_company_id, version, is_active, roles):
    company, actor = lock_company(request, expected_company_id, "members.manage")
    member = Membership.objects.filter(company=company, pk=member_id).first()
    if member is None:
        raise NotFound("Member unavailable.")
    if member.version != version:
        raise Conflict()
    old_roles = sorted(member.role_grants.values_list("role", flat=True))
    roles = sorted(set(roles))
    removes_admin = "company_admin" in old_roles and (
        not is_active or "company_admin" not in roles
    )
    if member.is_active and removes_admin:
        another_admin = (
            Membership.objects.filter(
                company=company,
                is_active=True,
                user__is_active=True,
                role_grants__role="company_admin",
            )
            .exclude(pk=member.pk)
            .exists()
        )
        if not another_admin:
            raise Conflict("Keep at least one active company administrator.")
    before = {"roles": old_roles, "is_active": member.is_active}
    member.is_active = is_active
    member.version += 1
    member.save(update_fields=["is_active", "version"])
    member.role_grants.exclude(role__in=roles).delete()
    current_roles = set(member.role_grants.values_list("role", flat=True))
    RoleGrant.objects.bulk_create(
        [
            RoleGrant(membership=member, role=role)
            for role in roles
            if role not in current_roles
        ]
    )
    record_access_event(
        request.user,
        company.id,
        "member_updated",
        member.id,
        {"before": before, "after": {"roles": roles, "is_active": is_active}},
    )
    return member
