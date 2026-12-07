from django.urls import include, path

from config.health import DatabaseHealth

urlpatterns = [
    path("api/v1/administration/", include("apps.tenants.urls")),
    path("health/", DatabaseHealth.as_view(), name="database-health"),
    path("api/v1/", include("apps.accounts.urls")),
]
