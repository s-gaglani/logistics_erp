from django.urls import path

from apps.drivers.views import DriverDirectory

urlpatterns = [
    path("", DriverDirectory.as_view()),
    path("<uuid:record_id>/", DriverDirectory.as_view()),
]
