from django.http import HttpResponse, JsonResponse

from .models import SiteSettings

# Staff must still be able to sign in, and payment confirmations must never be turned away.
OPEN_DURING_MAINTENANCE = ("/api/session/", "/api/auth/login/", "/api/auth/logout/", "/api/site/", "/api/admin/", "/api/orders/webhooks/")


class HealthCheckMiddleware:
    """Answers the host's health probe before host checks and HTTPS redirects apply."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/healthz":
            return HttpResponse("ok", content_type="text/plain")
        return self.get_response(request)


class MaintenanceModeMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith("/api/") and not request.path.startswith(OPEN_DURING_MAINTENANCE):
            site = SiteSettings.load()
            if site.maintenance_mode and not (request.user.is_authenticated and request.user.is_team):
                return JsonResponse(
                    {"message": site.maintenance_message or "We will be back shortly.", "code": "maintenance", "errors": {}},
                    status=503,
                )
        return self.get_response(request)
