"""Local development. Never use this module on a public host."""
from .base import *  # noqa: F403
from .base import CORS_ALLOWED_ORIGINS, CSRF_TRUSTED_ORIGINS, env

DEBUG = True
SECRET_KEY = env("DJANGO_SECRET_KEY", "development-only-key-not-used-in-production")
ALLOWED_HOSTS = ["*"]
VITE = ["http://localhost:5173", "http://127.0.0.1:5173"]
CORS_ALLOWED_ORIGINS = [*CORS_ALLOWED_ORIGINS, *VITE]
CSRF_TRUSTED_ORIGINS = [*CSRF_TRUSTED_ORIGINS, *VITE]
