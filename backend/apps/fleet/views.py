from apps.fleet.models import Vehicle
from apps.fleet.serializers import VehicleInput, VehicleOutput
from apps.fleet.services import save_vehicle
from common.directories.views import DirectoryView


class VehicleDirectory(DirectoryView):
    model = Vehicle
    input_serializer = VehicleInput
    output_serializer = VehicleOutput
    read_permission = "vehicles.read"
    write_permission = "vehicles.manage"
    save_record = staticmethod(save_vehicle)
