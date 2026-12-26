from zoneinfo import available_timezones

from django.conf import settings as django_settings
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import activity
from apps.core.models import DeliverySettings, RestaurantSettings, SiteSettings
from apps.core.permissions import IsKitchen, IsManager, IsOwner
from apps.orders.gateways import GATEWAYS, get_gateway

from .. import reports
from ..serializers import DeliverySettingsSerializer, RestaurantSettingsSerializer, SiteSettingsSerializer


class SettingsView(APIView):
    """GET and PATCH for one settings record. Subclasses name the model."""

    permission_classes = [IsOwner]
    model = serializer = None
    title = page = ""

    def get(self, request):
        return Response({"values": self.serializer(self.model.load()).data, **self.extra()})

    def patch(self, request):
        form = self.serializer(self.model.load(), data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        form.save()
        activity.log(request.user, f"Updated {self.title} settings", self.page)
        return self.get(request)

    def extra(self):
        return {}


class SiteSettingsView(SettingsView):
    model, serializer = SiteSettings, SiteSettingsSerializer
    title, page = "website", "/admin/settings/website"


class RestaurantSettingsView(SettingsView):
    model, serializer = RestaurantSettings, RestaurantSettingsSerializer
    title, page = "restaurant", "/admin/settings/restaurant"

    def extra(self):
        return {"timezones": sorted(available_timezones())}


class DeliverySettingsView(SettingsView):
    model, serializer = DeliverySettings, DeliverySettingsSerializer
    title, page = "delivery and payment", "/admin/settings/delivery"

    def extra(self):
        known = django_settings.PAYMENT_GATEWAY in GATEWAYS
        return {
            "gateway": {
                "name": django_settings.PAYMENT_GATEWAY,
                "configured": known and get_gateway().configured(),
                "webhook": bool(django_settings.STRIPE_WEBHOOK_SECRET),
                "webhook_url": f"{django_settings.SITE_URL}/api/orders/webhooks/payment/",
            }
        }


class DashboardView(APIView):
    permission_classes = [IsManager]

    def get(self, request):
        days = {"7": 7, "30": 30, "90": 90}.get(request.query_params.get("days"), 30)
        return Response({**reports.overview(days), "setup": reports.setup_steps()})


class QueueView(APIView):
    """Small and polled often: what the sidebar shows as waiting."""

    permission_classes = [IsKitchen]

    def get(self, request):
        from apps.orders.models import Order
        from apps.reviews.models import Review

        newest = Order.objects.order_by("-id").values_list("id", flat=True).first()
        return Response(
            {
                "pending_orders": Order.objects.filter(status="pending").count(),
                "pending_reviews": Review.objects.filter(status="pending").count(),
                "newest_order": newest or 0,
            }
        )
