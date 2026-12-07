from apps.drivers.models import Driver
from common.directories.services import save_directory_record


def save_driver(request, values, record_id=None):
    return save_directory_record(
        request=request,
        model=Driver,
        permission="drivers.manage",
        values=values,
        record_id=record_id,
    )
