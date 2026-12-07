from datetime import timedelta

from django.contrib.auth import authenticate, login, logout
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.exceptions import AuthenticationFailed, Throttled

from apps.accounts.models import AccessEvent, LoginBucket
from apps.tenants.access import describe_membership, memberships_for


def enforce_login_limit(username, address):
    now = timezone.now()
    keys = [
        (salted_hmac("login-user", username.casefold()).hexdigest(), 10),
        (salted_hmac("login-address", address).hexdigest(), 60),
    ]
    for key, limit in keys:
        with transaction.atomic():
            bucket, _ = LoginBucket.objects.select_for_update().get_or_create(
                key=key, defaults={"expires_at": now + timedelta(minutes=15)}
            )
            if bucket.expires_at <= now:
                bucket.attempts = 0
                bucket.expires_at = now + timedelta(minutes=15)
            blocked = bucket.attempts >= limit
            if not blocked:
                bucket.attempts += 1
                bucket.save(update_fields=["attempts", "expires_at"])
        if blocked:
            raise Throttled(wait=max(1, int((bucket.expires_at - now).total_seconds())))


def session_data(request):
    memberships = [describe_membership(item) for item in memberships_for(request.user)]
    selected = request.session.get("membership_id")
    active = next((item["id"] for item in memberships if item["id"] == selected), None)
    return {
        "user": {"username": request.user.username},
        "memberships": memberships,
        "active_membership_id": active,
    }


def sign_in(request, username, password):
    enforce_login_limit(username, request.META.get("REMOTE_ADDR", "unknown"))
    user = authenticate(request, username=username, password=password)
    if user is None:
        raise AuthenticationFailed("The username or password is incorrect.")
    with transaction.atomic():
        login(request, user)
        request.session.pop("membership_id", None)
        first = memberships_for(user).first()
        if first is not None:
            request.session["membership_id"] = str(first.id)
        AccessEvent.objects.create(
            actor=user, company_id=first.company_id if first else None, action="sign_in"
        )
    return session_data(request)


def sign_out(request):
    with transaction.atomic():
        AccessEvent.objects.create(actor=request.user, action="sign_out")
        logout(request)
