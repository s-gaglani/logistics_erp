from apps.customers.models import Customer
from apps.customers.serializers import CustomerInput, CustomerOutput
from apps.customers.services import save_customer
from common.directories.views import DirectoryView


class CustomerDirectory(DirectoryView):
    model = Customer
    input_serializer = CustomerInput
    output_serializer = CustomerOutput
    read_permission = "customers.read"
    write_permission = "customers.manage"
    save_record = staticmethod(save_customer)
