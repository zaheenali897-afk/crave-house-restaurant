from rest_framework import serializers

from apps.core.images import asset_data

from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "description", "image", "product_count"]

    def get_image(self, obj):
        return asset_data(obj.image)


def variation_data(size):
    return {
        "id": size.pk,
        "name": size.name,
        "detail": size.detail,
        "price": str(size.price),
        "sale_price": str(size.sale_price) if size.on_sale else None,
        "current_price": str(size.current_price),
        "image": asset_data(size.image),
        "is_available": size.is_available,
        "is_default": size.is_default,
    }


class ProductCardSerializer(serializers.ModelSerializer):
    """List view. from_price needs ProductQuerySet.with_from_price()."""

    image = serializers.SerializerMethodField()
    hover_image = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    from_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    compare_price = serializers.SerializerMethodField()
    has_options = serializers.SerializerMethodField()
    has_range = serializers.SerializerMethodField(help_text="Sizes cost different amounts, so from_price is only the start.")
    orderable = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = ["id", "name", "slug", "summary", "label", "image", "hover_image", "category", "from_price",
                  "compare_price", "has_options", "has_range", "orderable", "is_featured", "is_bestseller"]

    def get_image(self, obj):
        return asset_data(obj.image)

    def get_hover_image(self, obj):
        first = next(iter(obj.gallery.all()), None)
        return asset_data(first.asset) if first else None

    def get_category(self, obj):
        return {"name": obj.category.name, "slug": obj.category.slug}

    def get_compare_price(self, obj):
        """The crossed-out price that belongs to from_price, when that one is a sale price."""
        sizes = [s for s in obj.variations.all() if s.is_available]
        source = min(sizes, key=lambda s: s.current_price) if sizes else obj
        return str(source.price) if source.on_sale else None

    def get_has_range(self, obj):
        return len({s.current_price for s in obj.variations.all() if s.is_available}) > 1

    def get_has_options(self, obj):
        return bool(obj.variations.all()) or any(g.is_active for g in obj.addon_groups.all())


class ProductDetailSerializer(ProductCardSerializer):
    gallery = serializers.SerializerMethodField()
    variations = serializers.SerializerMethodField()
    addon_groups = serializers.SerializerMethodField()
    price = serializers.DecimalField(max_digits=10, decimal_places=2)
    current_price = serializers.DecimalField(max_digits=10, decimal_places=2)
    sale_price = serializers.SerializerMethodField()
    stock_left = serializers.SerializerMethodField()

    class Meta(ProductCardSerializer.Meta):
        fields = [*ProductCardSerializer.Meta.fields, "description", "ingredients", "allergens", "gallery", "price",
                  "sale_price", "current_price", "variation_label", "variations", "addon_groups", "prep_minutes",
                  "stock_left", "seo_title", "seo_description"]

    def get_gallery(self, obj):
        return [asset_data(i.asset) for i in obj.gallery.all()]

    def get_sale_price(self, obj):
        return str(obj.sale_price) if obj.on_sale else None

    def get_variations(self, obj):
        return [variation_data(v) for v in obj.variations.all()]

    def get_addon_groups(self, obj):
        return [
            {
                "id": g.pk,
                "name": g.name,
                "help_text": g.help_text,
                "min_select": g.min_select,
                "max_select": g.max_select,
                "addons": [
                    {"id": a.pk, "name": a.name, "price": str(a.price), "is_available": a.is_available}
                    for a in g.addons.all()
                ],
            }
            for g in obj.addon_groups.all()
            if g.is_active
        ]

    def get_stock_left(self, obj):
        """Only worth telling a customer when it is running out."""
        if obj.track_stock and 0 < obj.stock_quantity <= obj.low_stock_threshold:
            return obj.stock_quantity
        return None
