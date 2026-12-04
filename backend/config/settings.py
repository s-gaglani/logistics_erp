import os

SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
ALLOWED_HOSTS = ["127.0.0.1", "localhost", "[::1]"]

INSTALLED_APPS = ["rest_framework"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("LOGISTICS_DB_NAME", "logistics_erp"),
        "USER": os.environ.get("LOGISTICS_DB_USER", "logistics_erp"),
        "PASSWORD": os.environ.get("LOGISTICS_DB_PASSWORD", ""),
        "HOST": os.environ.get("LOGISTICS_DB_HOST", "127.0.0.1"),
        "PORT": os.environ.get("LOGISTICS_DB_PORT", "5432"),
        "OPTIONS": {"connect_timeout": 2},
    },
}

TIME_ZONE = "UTC"
USE_TZ = True

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "UNAUTHENTICATED_USER": None,
}
