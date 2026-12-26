from rest_framework import serializers

from apps.core.serializers import PictureField

from .models import Banner, Promotion


class BannerSerializer(serializers.ModelSerializer):
    image = PictureField(read_only=True, queryset=None)

    class Meta:
        model = Banner
        fields = ["id", "title", "text", "image", "button_label", "link"]


class PromotionSerializer(serializers.ModelSerializer):
    image = PictureField(read_only=True, queryset=None)
    code = serializers.SerializerMethodField()

    class Meta:
        model = Promotion
        fields = ["id", "title", "text", "image", "button_label", "link", "code", "ends_at"]

    def get_code(self, obj):
        """A code that no longer works is not advertised."""
        return obj.coupon.code if obj.coupon and not obj.coupon.why_unusable() else ""
