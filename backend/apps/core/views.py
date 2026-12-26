import mimetypes
import posixpath

from django.conf import settings
from django.http import FileResponse, Http404, JsonResponse
from django.middleware.csrf import get_token
from django.utils._os import safe_join
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.serializers import UserSerializer
from apps.content.models import NavLink
from apps.orders.gateways import online_payment_available
from apps.promotions.models import Banner
from apps.promotions.serializers import BannerSerializer

from .hours import is_open
from .models import DeliverySettings, RestaurantSettings, SiteSettings
from .serializers import PublicDeliverySerializer, PublicRestaurantSerializer, PublicSiteSerializer


class SessionView(APIView):
    """First call of the app: who is signed in, and the CSRF token to send with changes."""

    def get(self, request):
        user = request.user if request.user.is_authenticated else None
        return Response({"csrf": get_token(request), "user": UserSerializer(user).data if user else None})


class SiteView(APIView):
    """Everything the frame of the site needs: names, hours, currency, navigation, announcement."""

    def get(self, request):
        restaurant = RestaurantSettings.load()
        delivery = DeliverySettings.load()
        links = {"header": [], "footer": []}
        for link in NavLink.objects.filter(is_visible=True):
            links[link.location].append({"id": link.pk, "label": link.label, "url": link.url})
        banner = Banner.objects.live().filter(placement=Banner.Placement.ANNOUNCEMENT).first()
        return Response(
            {
                "site": PublicSiteSerializer(SiteSettings.load()).data,
                "restaurant": PublicRestaurantSerializer(restaurant).data,
                "delivery": PublicDeliverySerializer(delivery).data,
                "links": links,
                "announcement": BannerSerializer(banner).data if banner else None,
                "is_open": is_open(restaurant.opening_hours, restaurant.timezone),
                "taking_orders": taking_orders(restaurant),
                "payment_methods": {"cash": delivery.cash_enabled, "online": online_payment_available(delivery)},
            }
        )


def taking_orders(restaurant):
    if not restaurant.accept_orders:
        return False
    return not restaurant.enforce_opening_hours or is_open(restaurant.opening_hours, restaurant.timezone)


class ApiNotFound(APIView):
    def initial(self, request, *args, **kwargs):
        raise NotFound("There is nothing at this address.")

    def get(self, request):
        raise NotFound


def csrf_failure(request, reason=""):
    return JsonResponse(
        {"message": "Your session expired. Reload the page and try again.", "code": "csrf", "errors": {}}, status=403
    )


def serve_media(request, path):
    """Uploads on single-service hosts. Names are random and never reused, so browsers may keep them."""
    clean = posixpath.normpath(path).lstrip("/")
    try:
        full = safe_join(settings.MEDIA_ROOT, clean)
        handle = open(full, "rb")
    except (ValueError, OSError) as exc:
        raise Http404 from exc
    response = FileResponse(handle, content_type=mimetypes.guess_type(full)[0] or "application/octet-stream")
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    return response
