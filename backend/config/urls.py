from django.urls import path

from config.health import DatabaseHealth

urlpatterns = [path("health/", DatabaseHealth.as_view(), name="database-health")]
