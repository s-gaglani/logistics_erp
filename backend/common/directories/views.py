from django.db import models
from rest_framework.exceptions import MethodNotAllowed, NotFound
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.accounts.views import PrivateResponseView
from apps.tenants.access import current_membership
from common.directories.serializers import DirectoryQuery


class DirectoryPagination(PageNumberPagination):
    page_size = 20


class DirectoryView(PrivateResponseView):
    """Modules supply models, serializers, permissions and write services."""

    def get(self, request, record_id=None):
        actor = current_membership(request, self.read_permission)
        records = self.model.objects.filter(company_id=actor.company_id)
        if record_id is not None:
            record = records.filter(pk=record_id).first()
            if record is None:
                raise NotFound("Record unavailable.")
            return Response(self.output_serializer(record).data)
        query = DirectoryQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        search = query.validated_data.get("search", "")
        status = query.validated_data["status"]
        if search:
            records = records.filter(
                models.Q(name__icontains=search) | models.Q(code__icontains=search)
            )
        if status != "all":
            records = records.filter(is_active=status == "active")
        pagination = DirectoryPagination()
        page = pagination.paginate_queryset(records.order_by("name", "pk"), request)
        response = pagination.get_paginated_response(
            self.output_serializer(page, many=True).data
        )
        response.data["company_id"] = str(actor.company_id)
        return response

    def post(self, request, record_id=None):
        if record_id is not None:
            raise MethodNotAllowed("POST")
        return self.write(request, None)

    def patch(self, request, record_id=None):
        if record_id is None:
            raise MethodNotAllowed("PATCH")
        return self.write(request, record_id)

    def write(self, request, record_id):
        current_membership(request, self.write_permission)
        data = self.input_serializer(
            data=request.data, context={"updating": record_id is not None}
        )
        data.is_valid(raise_exception=True)
        record = self.save_record(request, data.validated_data, record_id)
        return Response(
            self.output_serializer(record).data,
            status=201 if record_id is None else 200,
        )
