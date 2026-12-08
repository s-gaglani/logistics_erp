from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.accounts.views import PrivateResponseView
from apps.orders.selectors import get_order, list_orders
from apps.orders.serializers import (
    BookingActionInput,
    BookingDetail,
    BookingInput,
    BookingQuery,
    BookingRow,
    BookingUpdateInput,
    ConfirmationInput,
    ConfirmationReceipt,
)
from apps.orders.services import cancel_booking, confirm_booking, save_booking
from apps.tenants.access import current_membership


class BookingList(PrivateResponseView):
    def get(self, request):
        actor = current_membership(request, "orders.read")
        query = BookingQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        orders = list_orders(actor.company_id, **query.validated_data)
        pagination = PageNumberPagination()
        pagination.page_size = 20
        page = pagination.paginate_queryset(orders, request)
        response = pagination.get_paginated_response(BookingRow(page, many=True).data)
        response.data["company_id"] = str(actor.company_id)
        return response

    def post(self, request):
        current_membership(request, "orders.manage")
        data = BookingInput(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(
            BookingDetail(save_booking(request, **data.validated_data)).data, status=201
        )


class BookingRecord(PrivateResponseView):
    def get(self, request, order_id):
        actor = current_membership(request, "orders.read")
        return Response(BookingDetail(get_order(actor.company_id, order_id)).data)

    def patch(self, request, order_id):
        current_membership(request, "orders.manage")
        data = BookingUpdateInput(data=request.data)
        data.is_valid(raise_exception=True)
        order = save_booking(request, order_id=order_id, **data.validated_data)
        return Response(BookingDetail(order).data)


class ConfirmBooking(PrivateResponseView):
    def post(self, request, order_id):
        current_membership(request, "orders.confirm")
        data = ConfirmationInput(data=request.data)
        data.is_valid(raise_exception=True)
        receipt = confirm_booking(request, order_id, **data.validated_data)
        return Response(ConfirmationReceipt(receipt).data)


class CancelBooking(PrivateResponseView):
    def post(self, request, order_id):
        current_membership(request, "orders.cancel")
        data = BookingActionInput(data=request.data)
        data.is_valid(raise_exception=True)
        order = cancel_booking(request, order_id, **data.validated_data)
        return Response(BookingDetail(order).data)
