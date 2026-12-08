from django.urls import include, path

from config.health import DatabaseHealth

urlpatterns = [
    path("api/v1/customers/", include("apps.customers.urls")),
    path("api/v1/vehicles/", include("apps.fleet.urls")),
    path("api/v1/drivers/", include("apps.drivers.urls")),
    path("api/v1/orders/", include("apps.orders.urls")),
    path("api/v1/administration/", include("apps.tenants.urls")),
    path("health/", DatabaseHealth.as_view(), name="database-health"),
    path("api/v1/", include("apps.accounts.urls")),
]
