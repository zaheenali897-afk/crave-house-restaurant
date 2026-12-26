import re

from rest_framework import serializers

from .images import asset_data
from .models import DeliverySettings, MediaAsset, RestaurantSettings, SiteSettings

LINK = re.compile(r"^(/[^/\\]|/$|#|https?://|mailto:|tel:)", re.I)


def validate_link(value):
    """Links typed in the dashboard may never carry javascript: or similar."""
    value = (value or "").strip()
    if value and not LINK.match(value):
        raise serializers.ValidationError("Start links with / for a page on this site, or https:// for another site.")
    return value


class PictureField(serializers.PrimaryKeyRelatedField):
    """Takes an asset id, gives back everything needed to show the picture."""

    def __init__(self, **kwargs):
        kwargs.setdefault("queryset", MediaAsset.objects.all())
        kwargs.setdefault("allow_null", True)
        kwargs.setdefault("required", False)
        super().__init__(**kwargs)

    def use_pk_only_optimization(self):
        return False

    def to_representation(self, value):
        return asset_data(value)


class MediaAssetSerializer(serializers.ModelSerializer):
    class Meta:
        model = MediaAsset
        fields = ["id", "title", "alt", "credit", "width", "height", "created_at"]
        read_only_fields = ["width", "height", "created_at"]

    def to_representation(self, instance):
        return {**super().to_representation(instance), **asset_data(instance)}


SOCIAL = ["instagram_url", "facebook_url", "tiktok_url", "youtube_url", "x_url"]


class PublicSiteSerializer(serializers.ModelSerializer):
    logo = PictureField()

    class Meta:
        model = SiteSettings
        fields = ["site_name", "tagline", "logo", "footer_text", "footer_note", *SOCIAL, "seo_title", "seo_description",
                  "menu_seo_title", "menu_seo_description", "maintenance_mode", "maintenance_message"]


class PublicRestaurantSerializer(serializers.ModelSerializer):
    class Meta:
        model = RestaurantSettings
        fields = ["phone", "whatsapp", "email", "address", "city", "map_url", "opening_hours", "timezone",
                  "accept_orders", "currency_code", "currency_symbol", "currency_decimals", "tax_enabled", "tax_label",
                  "tax_rate", "tax_inclusive"]


class PublicDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliverySettings
        fields = ["delivery_enabled", "pickup_enabled", "delivery_fee", "free_delivery_threshold",
                  "minimum_order_amount", "delivery_minutes", "pickup_minutes", "area_note", "cities"]
