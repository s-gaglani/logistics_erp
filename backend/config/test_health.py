from unittest.mock import patch

from django.db import OperationalError
from django.test import SimpleTestCase
from django.urls import reverse


class DatabaseHealthTests(SimpleTestCase):
    def test_available_postgresql_returns_readiness(self):
        with patch("config.health.connection") as database:
            response = self.client.get(reverse("database-health"))

        database.cursor.return_value.__enter__.return_value.execute.assert_called_once_with(
            "SELECT 1"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"database": "available"})
        self.assertIn("no-store", response.headers["Cache-Control"])

    def test_unavailable_postgresql_returns_generic_failure(self):
        with patch("config.health.connection") as database:
            database.cursor.side_effect = OperationalError(
                "internal connection details"
            )
            response = self.client.get(reverse("database-health"))

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"database": "unavailable"})
        self.assertIn("no-store", response.headers["Cache-Control"])
