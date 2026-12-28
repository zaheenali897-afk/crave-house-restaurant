"""Production. Refuses to start when something essential is missing."""
from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F403
from .base import (
    CORS_ALLOWED_ORIGINS,
    CSRF_TRUSTED_ORIGINS,
    ON_VERCEL,
    SITE_URL,
    STORAGES,
    env,
    env_bool,
    env_int,
    env_list,
)

DEBUG = False

SECRET_KEY = env("DJANGO_SECRET_KEY")
if len(SECRET_KEY) < 40:
    raise ImproperlyConfigured("Set DJANGO_SECRET_KEY to a random value of at least 40 characters.")
if not env("DATABASE_URL"):
    raise ImproperlyConfigured("Set DATABASE_URL to your PostgreSQL connection string.")
if ON_VERCEL:
    _missing = [n for n in ("S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY") if not env(n)]
    if _missing:
        raise ImproperlyConfigured(f"Vercel keeps no uploaded files, so pictures need a bucket. Set {', '.join(_missing)}.")

# These hosts announce the service's own address, so the first deploy works before a domain is added.
_platform_names = (
    "RENDER_EXTERNAL_HOSTNAME", "RAILWAY_PUBLIC_DOMAIN",
    "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_BRANCH_URL", "VERCEL_URL",
)
_platform_hosts = [h for h in map(env, _platform_names) if h]
ALLOWED_HOSTS = [*env_list("ALLOWED_HOSTS"), *_platform_hosts]
if not ALLOWED_HOSTS:
    raise ImproperlyConfigured("Set ALLOWED_HOSTS to your domain name(s), separated by commas.")
if not env("SITE_URL"):
    SITE_URL = f"https://{ALLOWED_HOSTS[0].lstrip('.')}"  # noqa: F811
CSRF_TRUSTED_ORIGINS = list(
    dict.fromkeys([*CSRF_TRUSTED_ORIGINS, *CORS_ALLOWED_ORIGINS, SITE_URL, *(f"https://{h}" for h in _platform_hosts)])
)

HTTPS = env_bool("HTTPS", True)
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = HTTPS
SESSION_COOKIE_SECURE = HTTPS
CSRF_COOKIE_SECURE = HTTPS
SECURE_HSTS_SECONDS = env_int("HSTS_SECONDS", 2592000) if HTTPS else 0
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"

# Vite already fingerprints its files, so only compression is needed on top.
STORAGES = {**STORAGES, "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"}}


def WHITENOISE_IMMUTABLE_FILE_TEST(path, url):  # noqa: N802
    return "/assets/" in url


# Optional error monitoring by email: comma-separated addresses.
ADMINS = env_list("ERROR_EMAILS")
