from django.urls import path

from apps.fleet.views import VehicleDirectory

urlpatterns = [
    path("", VehicleDirectory.as_view()),
    path("<uuid:record_id>/", VehicleDirectory.as_view()),
]
