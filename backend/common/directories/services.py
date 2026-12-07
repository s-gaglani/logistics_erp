from django.db import IntegrityError, transaction
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.accounts.services import record_access_event
from apps.tenants.services import Conflict, lock_company


@transaction.atomic
def save_directory_record(*, request, model, permission, values, record_id=None):
    values = dict(values)
    company, _ = lock_company(request, values.pop("expected_company_id"), permission)
    version = values.pop("version", None)
    if record_id is None:
        record = model(company=company)
    else:
        record = model.objects.filter(company=company, pk=record_id).first()
        if record is None:
            raise NotFound("Record unavailable.")
        if record.version != version:
            raise Conflict()
    changed = sorted(
        key for key, value in values.items() if getattr(record, key) != value
    )
    before_active = record.is_active
    for key, value in values.items():
        setattr(record, key, value)
    if record_id is not None:
        record.version += 1
    try:
        with transaction.atomic():
            record.save()
    except IntegrityError as error:
        constraint = getattr(
            getattr(error.__cause__, "diag", None), "constraint_name", ""
        )
        if (
            constraint
            == f"{model._meta.app_label}_{model._meta.model_name}_code_unique"
        ):
            raise serializers.ValidationError(
                {
                    "code": [
                        "This identifier already exists, including archived records."
                    ]
                }
            ) from error
        raise
    record_access_event(
        request.user,
        company.id,
        f"{model._meta.model_name}_{'created' if record_id is None else 'updated'}",
        record.id,
        {
            "fields": changed,
            "is_active": {
                "before": None if record_id is None else before_active,
                "after": record.is_active,
            },
        },
    )
    return record
