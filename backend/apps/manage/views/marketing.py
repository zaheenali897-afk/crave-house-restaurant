import csv

from django.http import HttpResponse
from rest_framework.decorators import action

from apps.content.models import NewsletterSubscriber
from apps.core.pagination import PagePagination
from apps.promotions.models import Banner, Coupon, Promotion
from apps.reviews.models import Review

from ..serializers import (
    BannerAdminSerializer, CouponAdminSerializer, PromotionAdminSerializer, ReviewAdminSerializer, SubscriberSerializer,
)
from .base import ManagedViewSet


class CouponViewSet(ManagedViewSet):
    serializer_class = CouponAdminSerializer
    queryset = Coupon.objects.prefetch_related("products", "categories")
    noun, page = "coupon", "/admin/coupons"


class PromotionViewSet(ManagedViewSet):
    serializer_class = PromotionAdminSerializer
    queryset = Promotion.objects.select_related("image")
    noun, page = "promotion", "/admin/promotions"


class BannerViewSet(ManagedViewSet):
    serializer_class = BannerAdminSerializer
    queryset = Banner.objects.select_related("image")
    noun, page = "banner", "/admin/banners"


class ReviewViewSet(ManagedViewSet):
    """New reviews written here are manual entries from the team; they are never marked as verified."""

    serializer_class = ReviewAdminSerializer
    pagination_class = PagePagination
    noun, page = "review by", "/admin/reviews"

    def describe(self, instance):
        return instance.name

    def get_queryset(self):
        reviews = Review.objects.select_related("product")
        status = self.request.query_params.get("status")
        return reviews.filter(status=status) if status in Review.Status.values else reviews


class SubscriberViewSet(ManagedViewSet):
    serializer_class = SubscriberSerializer
    queryset = NewsletterSubscriber.objects.all()
    pagination_class = PagePagination
    noun, page = "subscriber", "/admin/subscribers"
    http_method_names = ["get", "delete"]

    def describe(self, instance):
        return instance.email

    @action(detail=False)
    def export(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="subscribers.csv"'
        writer = csv.writer(response)
        writer.writerow(["email", "joined"])
        for row in NewsletterSubscriber.objects.iterator():
            # A leading apostrophe stops spreadsheets from running an address as a formula.
            email = f"'{row.email}" if row.email[0] in "=+-@" else row.email
            writer.writerow([email, row.created_at.date().isoformat()])
        return response
