from rest_framework.exceptions import PermissionDenied

from apps.tenants.models import Membership

ROLE_PERMISSIONS = {
    "company_admin": {
        "customers.read",
        "customers.manage",
        "vehicles.read",
        "vehicles.manage",
        "drivers.read",
        "drivers.manage",
        "company.read",
        "company.update",
        "members.manage",
        "workspace.company",
        "workspace.operations",
        "orders.read",
        "orders.manage",
        "orders.confirm",
        "orders.cancel",
        "workspace.fleet",
    },
    "dispatcher": {
        "company.read",
        "workspace.operations",
        "orders.read",
        "orders.manage",
        "orders.confirm",
        "orders.cancel",
        "customers.read",
        "customers.manage",
        "vehicles.read",
        "drivers.read",
    },
    "fleet_manager": {
        "company.read",
        "workspace.fleet",
        "vehicles.read",
        "vehicles.manage",
        "drivers.read",
        "drivers.manage",
    },
}
WORKSPACES = {
    "company": "Company administration",
    "operations": "Operations and dispatch",
    "fleet": "Fleet",
}


def memberships_for(user):
    return (
        Membership.objects.filter(user=user, is_active=True, company__is_active=True)
        .select_related("company")
        .prefetch_related("role_grants")
        .order_by("company__name", "id")
    )


def describe_membership(membership):
    roles = sorted(grant.role for grant in membership.role_grants.all())
    permissions = sorted(
        {permission for role in roles for permission in ROLE_PERMISSIONS[role]}
    )
    return {
        "id": str(membership.id),
        "company": {"id": str(membership.company_id), "name": membership.company.name},
        "roles": roles,
        "permissions": permissions,
        "workspaces": [
            {"id": key, "name": name}
            for key, name in WORKSPACES.items()
            if f"workspace.{key}" in permissions
        ],
    }


def current_membership(request, permission):
    membership = (
        memberships_for(request.user)
        .filter(pk=request.session.get("membership_id"))
        .first()
    )
    if membership is None:
        raise PermissionDenied("Select an active company membership.")
    if permission not in describe_membership(membership)["permissions"]:
        raise PermissionDenied("You do not have permission for this action.")
    return membership
