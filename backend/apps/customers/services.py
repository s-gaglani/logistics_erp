from apps.customers.models import Customer
from common.directories.services import save_directory_record


def save_customer(request, values, record_id=None):
    return save_directory_record(
        request=request,
        model=Customer,
        permission="customers.manage",
        values=values,
        record_id=record_id,
    )
