from apps.drivers.models import Driver
from apps.drivers.serializers import DriverInput, DriverOutput
from apps.drivers.services import save_driver
from common.directories.views import DirectoryView


class DriverDirectory(DirectoryView):
    model = Driver
    input_serializer = DriverInput
    output_serializer = DriverOutput
    read_permission = "drivers.read"
    write_permission = "drivers.manage"
    save_record = staticmethod(save_driver)
