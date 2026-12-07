from apps.fleet.models import Vehicle
from common.directories.services import save_directory_record


def save_vehicle(request, values, record_id=None):
    return save_directory_record(
        request=request,
        model=Vehicle,
        permission="vehicles.manage",
        values=values,
        record_id=record_id,
    )
