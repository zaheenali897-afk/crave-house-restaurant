"""Shapes used only by the dashboard. They show and accept far more than the public ones."""
from zoneinfo import available_timezones

from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import AddressSerializer, clean_phone
from apps.catalog.models import Category, Product, ProductAddon, ProductAddonGroup, ProductImage, ProductVariation
from apps.content.models import HomepageSection, NavLink, NewsletterSubscriber
from apps.content.section_types import SECTION_TYPES, clean_content
from apps.core.hours import clean_opening_hours
from apps.core.models import DeliverySettings, MediaAsset, RestaurantSettings, SiteSettings
from apps.core.serializers import PictureField, validate_link
from apps.orders.models import Order, OrderEvent, Payment
from apps.orders.serializers import OrderItemSerializer, OrderSerializer
from apps.orders.workflow import next_statuses, waiting_for_payment
from apps.promotions.models import Banner, Coupon, Promotion
from apps.reviews.models import Review


def unique_slug(model, wanted, name, instance=None):
    base = slugify(wanted or name)[:80] or "item"
    slug, n = base, 2
    others = model.objects.exclude(pk=instance.pk) if instance else model.objects
    while others.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


def check_sale(data, instance=None):
    price = data.get("price", getattr(instance, "price", None))
    sale = data.get("sale_price", getattr(instance, "sale_price", None))
    if sale is not None and price is not None and sale >= price:
        raise serializers.ValidationError({"sale_price": "The sale price has to be lower than the regular price."})


class CategoryAdminSerializer(serializers.ModelSerializer):
    slug = serializers.CharField(required=False, allow_blank=True, max_length=90)
    image = PictureField()
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "description", "image", "sort_order", "is_active", "seo_title",
                  "seo_description", "product_count"]
        read_only_fields = ["sort_order"]

    def validate(self, data):
        if "slug" in data or not self.instance:
            data["slug"] = unique_slug(Category, data.get("slug"), data.get("name") or self.instance.name, self.instance)
        return data

    def create(self, data):
        data.setdefault("sort_order", Category.objects.count())
        return super().create(data)


class VariationAdminSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False, allow_null=True)
    image = PictureField()

    class Meta:
        model = ProductVariation
        fields = ["id", "name", "detail", "sku", "price", "sale_price", "image", "is_available", "is_default"]

    def validate(self, data):
        check_sale(data)
        return data


class ProductAdminSerializer(serializers.ModelSerializer):
    """The whole product in one save: details, gallery order, sizes and which extras it offers."""

    slug = serializers.CharField(required=False, allow_blank=True, max_length=140)
    sku = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=40)
    image = PictureField()
    gallery = serializers.ListField(child=serializers.IntegerField(), required=False, max_length=20)
    variations = VariationAdminSerializer(many=True, required=False)
    addon_groups = serializers.PrimaryKeyRelatedField(many=True, required=False, queryset=ProductAddonGroup.objects.all())

    class Meta:
        model = Product
        fields = ["id", "name", "slug", "sku", "category", "summary", "description", "ingredients", "allergens",
                  "label", "image", "gallery", "price", "sale_price", "is_published", "is_available", "is_featured",
                  "is_bestseller", "prep_minutes", "variation_label", "variations", "addon_groups", "track_stock",
                  "stock_quantity", "low_stock_threshold", "seo_title", "seo_description", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def validate_sku(self, value):
        value = (value or "").strip() or None
        others = Product.objects.exclude(pk=self.instance.pk) if self.instance else Product.objects
        if value and others.filter(sku__iexact=value).exists():
            raise serializers.ValidationError("Another product already uses this SKU.")
        return value

    def validate_gallery(self, ids):
        if MediaAsset.objects.filter(pk__in=ids).count() != len(set(ids)):
            raise serializers.ValidationError("One of the pictures is no longer in the library.")
        return list(dict.fromkeys(ids))

    def validate_variations(self, rows):
        names = [r["name"].strip().lower() for r in rows]
        if len(set(names)) != len(names):
            raise serializers.ValidationError("Two sizes have the same name.")
        own = set(self.instance.variations.values_list("pk", flat=True)) if self.instance else set()
        if any(r.get("id") and r["id"] not in own for r in rows):
            raise serializers.ValidationError("One of the sizes belongs to another product.")
        return rows

    def validate(self, data):
        check_sale(data, self.instance)
        if "slug" in data or not self.instance:
            data["slug"] = unique_slug(Product, data.get("slug"), data.get("name") or self.instance.name, self.instance)
        return data

    @transaction.atomic
    def create(self, data):
        gallery, sizes, groups = data.pop("gallery", []), data.pop("variations", []), data.pop("addon_groups", [])
        data["sort_order"] = Product.objects.filter(category=data["category"]).count()
        product = Product.objects.create(**data)
        self._save_parts(product, gallery, sizes, groups)
        return product

    @transaction.atomic
    def update(self, product, data):
        gallery, sizes, groups = data.pop("gallery", None), data.pop("variations", None), data.pop("addon_groups", None)
        for name, value in data.items():
            setattr(product, name, value)
        product.save()
        self._save_parts(product, gallery, sizes, groups)
        return Product.objects.get(pk=product.pk)

    def _save_parts(self, product, gallery, sizes, groups):
        if gallery is not None:
            product.gallery.all().delete()
            ProductImage.objects.bulk_create(
                ProductImage(product=product, asset_id=pk, sort_order=n) for n, pk in enumerate(gallery)
            )
        if groups is not None:
            product.addon_groups.set(groups)
        if sizes is not None:
            keep = [s["id"] for s in sizes if s.get("id")]
            product.variations.exclude(pk__in=keep).delete()
            # Park the names first so two sizes can swap names without tripping the unique rule.
            for pk in keep:
                product.variations.filter(pk=pk).update(name=f"~{pk}")
            default = next((n for n, s in enumerate(sizes) if s.get("is_default")), 0)
            for n, size in enumerate(sizes):
                size = {**size, "sort_order": n, "is_default": n == default}
                pk = size.pop("id", None)
                if pk:
                    current = product.variations.get(pk=pk)
                    for name, value in size.items():
                        setattr(current, name, value)
                    current.save()
                else:
                    ProductVariation.objects.create(product=product, **size)

    def to_representation(self, product):
        from apps.core.images import asset_data

        data = {f: getattr(product, f) for f in self.Meta.fields if f not in ("category", "image", "gallery", "variations", "addon_groups")}
        for name in ("price", "sale_price"):
            data[name] = None if data[name] is None else str(data[name])
        return {
            **data,
            "sku": product.sku or "",
            "category": product.category_id,
            "category_name": product.category.name,
            "image": asset_data(product.image),
            "gallery": [asset_data(i.asset) for i in product.gallery.select_related("asset")],
            "variations": VariationAdminSerializer(product.variations.select_related("image"), many=True).data,
            "addon_groups": [g.pk for g in product.addon_groups.all()],
        }


class ProductRowSerializer(serializers.ModelSerializer):
    image = PictureField(read_only=True, queryset=None)
    category_name = serializers.CharField(source="category.name")
    from_price = serializers.CharField()
    sizes = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "slug", "sku", "category", "category_name", "image", "from_price", "sizes",
                  "is_published", "is_available", "is_featured", "is_bestseller", "track_stock", "stock_quantity",
                  "low_stock_threshold"]

    def get_sizes(self, obj):
        return len(obj.variations.all())


class AddonSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False, allow_null=True)

    class Meta:
        model = ProductAddon
        fields = ["id", "name", "price", "is_available"]


class AddonGroupSerializer(serializers.ModelSerializer):
    addons = AddonSerializer(many=True)
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = ProductAddonGroup
        fields = ["id", "name", "help_text", "min_select", "max_select", "is_active", "addons", "product_count"]

    def get_product_count(self, obj):
        return obj.products.count()

    def validate(self, data):
        low = data.get("min_select", getattr(self.instance, "min_select", 0))
        high = data.get("max_select", getattr(self.instance, "max_select", 1))
        if high < 1 or low > high:
            raise serializers.ValidationError({"max_select": "Has to be at least 1 and not below the minimum."})
        if "addons" in data:
            if len(data["addons"]) < max(1, low):
                raise serializers.ValidationError({"addons": "Add enough options to meet the minimum."})
            own = set(self.instance.addons.values_list("pk", flat=True)) if self.instance else set()
            if any(a.get("id") and a["id"] not in own for a in data["addons"]):
                raise serializers.ValidationError({"addons": "One option belongs to another group."})
        return data

    @transaction.atomic
    def create(self, data):
        addons = data.pop("addons")
        group = ProductAddonGroup.objects.create(sort_order=ProductAddonGroup.objects.count(), **data)
        self._save_addons(group, addons)
        return group

    @transaction.atomic
    def update(self, group, data):
        addons = data.pop("addons", None)
        group = super().update(group, data)
        if addons is not None:
            self._save_addons(group, addons)
        return group

    def _save_addons(self, group, addons):
        group.addons.exclude(pk__in=[a["id"] for a in addons if a.get("id")]).delete()
        for n, addon in enumerate(addons):
            pk = addon.pop("id", None)
            ProductAddon.objects.update_or_create(pk=pk, defaults={**addon, "group": group, "sort_order": n})


class CouponAdminSerializer(serializers.ModelSerializer):
    problem = serializers.CharField(source="why_unusable", read_only=True)

    class Meta:
        model = Coupon
        fields = ["id", "code", "description", "kind", "value", "minimum_order", "starts_at", "expires_at",
                  "usage_limit", "used_count", "is_active", "products", "categories", "problem"]
        read_only_fields = ["used_count"]
        extra_kwargs = {"code": {"validators": []}, "products": {"required": False}, "categories": {"required": False}}

    def validate_code(self, value):
        value = value.strip().upper()
        if not value.replace("-", "").isalnum():
            raise serializers.ValidationError("Use letters, numbers and dashes only.")
        others = Coupon.objects.exclude(pk=self.instance.pk) if self.instance else Coupon.objects
        if others.filter(code=value).exists():
            raise serializers.ValidationError("This code already exists.")
        return value

    def validate(self, data):
        def now(name):
            return data.get(name, getattr(self.instance, name, None))

        if (now("value") or 0) <= 0:
            raise serializers.ValidationError({"value": "The discount has to be more than zero."})
        if (now("kind") or "percent") == "percent" and now("value") > 100:
            raise serializers.ValidationError({"value": "A percentage cannot be over 100."})
        if now("starts_at") and now("expires_at") and now("expires_at") <= now("starts_at"):
            raise serializers.ValidationError({"expires_at": "The end has to be after the start."})
        return data


class ScheduledSerializer(serializers.ModelSerializer):
    image = PictureField()

    def validate_link(self, value):
        return validate_link(value)

    def validate(self, data):
        starts = data.get("starts_at", getattr(self.instance, "starts_at", None))
        ends = data.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts and ends and ends <= starts:
            raise serializers.ValidationError({"ends_at": "The end has to be after the start."})
        return data

    def create(self, data):
        return super().create({"sort_order": self.Meta.model.objects.count(), **data})


class PromotionAdminSerializer(ScheduledSerializer):
    class Meta:
        model = Promotion
        fields = ["id", "title", "text", "image", "coupon", "button_label", "link", "is_active", "starts_at", "ends_at"]


class BannerAdminSerializer(ScheduledSerializer):
    class Meta:
        model = Banner
        fields = ["id", "placement", "title", "text", "image", "button_label", "link", "is_active", "starts_at", "ends_at"]


class SectionSerializer(serializers.ModelSerializer):
    label = serializers.SerializerMethodField()

    class Meta:
        model = HomepageSection
        fields = ["id", "kind", "label", "content", "is_visible", "updated_at"]
        read_only_fields = ["updated_at"]

    def get_label(self, obj):
        return SECTION_TYPES[obj.kind]["label"]

    def validate(self, data):
        kind = self.instance.kind if self.instance else data.get("kind")
        if self.instance:
            data.pop("kind", None)
        elif not SECTION_TYPES.get(kind, {}).get("repeatable") and HomepageSection.objects.filter(kind=kind).exists():
            raise serializers.ValidationError({"kind": "The homepage already has this section."})
        if "content" in data:
            data["content"] = clean_content(kind, data["content"])
        return data

    def create(self, data):
        return super().create({"sort_order": HomepageSection.objects.count(), **data})


class NavLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = NavLink
        fields = ["id", "location", "label", "url", "is_visible"]

    def validate_url(self, value):
        return validate_link(value)

    def create(self, data):
        return super().create({"sort_order": NavLink.objects.count(), **data})


class SubscriberSerializer(serializers.ModelSerializer):
    class Meta:
        model = NewsletterSubscriber
        fields = ["id", "email", "created_at"]


class ReviewAdminSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", default="", read_only=True)
    from_customer = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "product", "product_name", "name", "rating", "body", "status", "is_featured", "is_verified",
                  "from_customer", "created_at"]
        read_only_fields = ["is_verified", "created_at"]

    def get_from_customer(self, obj):
        return obj.user_id is not None


class OrderAdminRowSerializer(serializers.ModelSerializer):
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ["id", "number", "status", "fulfilment", "customer_name", "phone", "city", "total",
                  "currency_symbol", "currency_decimals", "payment_method", "payment_status", "created_at", "item_count"]

    def get_item_count(self, obj):
        return sum(i.quantity for i in obj.items.all())


class OrderAdminSerializer(OrderSerializer):
    items = OrderItemSerializer(many=True)
    events = serializers.SerializerMethodField()
    payments = serializers.SerializerMethodField()
    next_statuses = serializers.SerializerMethodField()
    waiting_for_payment = serializers.SerializerMethodField()
    customer_id = serializers.SerializerMethodField()

    class Meta(OrderSerializer.Meta):
        fields = ["id", *[f for f in OrderSerializer.Meta.fields if f != "timeline"], "events", "payments",
                  "next_statuses", "waiting_for_payment", "customer_id"]

    def get_customer_id(self, obj):
        return obj.user_id

    def get_events(self, obj):
        return [
            {
                "id": e.pk, "kind": e.kind, "status": e.status, "message": e.message, "at": e.created_at,
                "actor": e.actor.name if e.actor else "",
            }
            for e in OrderEvent.objects.filter(order=obj).select_related("actor").order_by("-id")
        ]

    def get_payments(self, obj):
        return [
            {
                "id": p.pk, "provider": p.provider, "status": p.status, "amount": str(p.amount),
                "transaction_id": p.transaction_id, "at": p.verified_at or p.created_at,
            }
            for p in Payment.objects.filter(order=obj)
        ]

    def get_next_statuses(self, obj):
        return next_statuses(obj)

    def get_waiting_for_payment(self, obj):
        return waiting_for_payment(obj)


class CustomerRowSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(source="profile.phone", default="")
    order_count = serializers.IntegerField(read_only=True)
    spent = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = User
        fields = ["id", "name", "email", "phone", "is_active", "created_at", "last_login", "order_count", "spent"]


class CustomerDetailSerializer(CustomerRowSerializer):
    addresses = AddressSerializer(many=True, read_only=True)
    internal_note = serializers.CharField(source="profile.internal_note", default="")
    marketing_opt_in = serializers.BooleanField(source="profile.marketing_opt_in", default=False)

    class Meta(CustomerRowSerializer.Meta):
        fields = [*CustomerRowSerializer.Meta.fields, "addresses", "internal_note", "marketing_opt_in"]


class TeamSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "is_active", "last_login"]


# --- settings ---------------------------------------------------------------


class SiteSettingsSerializer(serializers.ModelSerializer):
    logo = PictureField()
    share_image = PictureField()

    class Meta:
        model = SiteSettings
        exclude = ["id"]


class RestaurantSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = RestaurantSettings
        exclude = ["id"]

    def validate_phone(self, value):
        return clean_phone(value)

    validate_whatsapp = validate_phone

    def validate_timezone(self, value):
        if value not in available_timezones():
            raise serializers.ValidationError("Choose a time zone from the list, such as Asia/Karachi.")
        return value

    def validate_currency_code(self, value):
        value = value.strip().upper()
        if len(value) != 3 or not value.isalpha():
            raise serializers.ValidationError("Use the three-letter code, such as PKR.")
        return value

    def validate_opening_hours(self, value):
        try:
            return clean_opening_hours(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class DeliverySettingsSerializer(serializers.ModelSerializer):
    cities = serializers.ListField(child=serializers.CharField(max_length=80), required=False, max_length=100)

    class Meta:
        model = DeliverySettings
        exclude = ["id"]

    def validate(self, data):
        def now(name):
            return data.get(name, getattr(self.instance, name))

        if not now("delivery_enabled") and not now("pickup_enabled"):
            raise serializers.ValidationError({"pickup_enabled": "Keep delivery or pickup on, or stop taking orders under Hours."})
        if not now("cash_enabled") and not now("online_enabled"):
            raise serializers.ValidationError({"cash_enabled": "Customers need at least one way to pay."})
        return data
