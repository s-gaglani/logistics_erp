from django.urls import path

from apps.orders.views import BookingList, BookingRecord, CancelBooking, ConfirmBooking

urlpatterns = [
    path("", BookingList.as_view(), name="booking-list"),
    path("<uuid:order_id>/", BookingRecord.as_view(), name="booking-detail"),
    path("<uuid:order_id>/confirm/", ConfirmBooking.as_view(), name="booking-confirm"),
    path("<uuid:order_id>/cancel/", CancelBooking.as_view(), name="booking-cancel"),
]
