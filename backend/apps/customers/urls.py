from django.urls import path

from apps.customers.views import CustomerDirectory

urlpatterns = [
    path("", CustomerDirectory.as_view()),
    path("<uuid:record_id>/", CustomerDirectory.as_view()),
]
