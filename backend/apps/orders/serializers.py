from rest_framework import serializers

from apps.accounts.serializers import clean_phone
from apps.core.images import asset_data

from .models import Order


class CheckoutSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=40)
    fulfilment = serializers.ChoiceField(choices=Order.Fulfilment.choices)
    address = serializers.CharField(max_length=240, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    delivery_instructions = serializers.CharField(max_length=240, required=False, allow_blank=True, default="")
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    payment_method = serializers.ChoiceField(choices=Order.Method.choices)
    # What the customer saw. Only compared with our own sum, never used as a price.
    expected_total = serializers.DecimalField(max_digits=10, decimal_places=2)

    def validate_phone(self, value):
        return clean_phone(value)

    def validate(self, data):
        if data["fulfilment"] == "delivery":
            missing = {k: t for k, t in (("address", "Where should we bring it?"), ("city", "Which city?")) if not data[k]}
            if missing:
                raise serializers.ValidationError(missing)
        return data


class OrderItemSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    product_slug = serializers.CharField(source="product.slug", default="")
    product_name = serializers.CharField()
    variation_name = serializers.CharField()
    sku = serializers.CharField()
    addons = serializers.JSONField()
    image = serializers.SerializerMethodField()
    unit_price = serializers.CharField()
    quantity = serializers.IntegerField()
    line_total = serializers.CharField()

    def get_image(self, obj):
        return asset_data(obj.image)


class OrderSerializer(serializers.ModelSerializer):
    """What a customer may see of their own order."""

    items = OrderItemSerializer(many=True)
    timeline = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ["number", "token", "status", "fulfilment", "customer_name", "email", "phone", "address", "city",
                  "delivery_instructions", "notes", "subtotal", "discount", "coupon_code", "delivery_fee", "tax",
                  "tax_label", "tax_inclusive", "total", "currency_code", "currency_symbol", "currency_decimals",
                  "payment_method", "payment_status", "estimated_minutes", "created_at", "items", "timeline"]

    def get_timeline(self, obj):
        return [{"status": e.status, "at": e.created_at} for e in obj.events.all() if e.kind == "status"]


class OrderRowSerializer(serializers.ModelSerializer):
    summary = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ["number", "token", "status", "fulfilment", "total", "currency_symbol", "currency_decimals",
                  "payment_status", "created_at", "summary"]

    def get_summary(self, obj):
        return ", ".join(f"{i.quantity} × {i.product_name}" for i in obj.items.all())
