from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Case, F, Min, Q, When
from django.db.models.functions import Coalesce

from apps.core.models import MediaAsset, TimeStamped

PRICE = {"max_digits": 10, "decimal_places": 2, "validators": [MinValueValidator(0)]}


def picture(**extra):
    return models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name="+", **extra)


class Priced(models.Model):
    price = models.DecimalField(**PRICE)
    sale_price = models.DecimalField(null=True, blank=True, **PRICE)

    class Meta:
        abstract = True

    @property
    def on_sale(self):
        return self.sale_price is not None and self.sale_price < self.price

    @property
    def current_price(self):
        return self.sale_price if self.on_sale else self.price


class Category(TimeStamped):
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=90, unique=True)
    description = models.CharField(max_length=240, blank=True)
    image = picture()
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    seo_title = models.CharField(max_length=70, blank=True)
    seo_description = models.CharField(max_length=170, blank=True)

    class Meta:
        ordering = ["sort_order", "id"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class ProductAddonGroup(models.Model):
    """A question asked on the product page: "Make it a meal", "Extra cheese", "Pick your side"."""

    name = models.CharField(max_length=80)
    help_text = models.CharField(max_length=160, blank=True)
    min_select = models.PositiveSmallIntegerField(default=0)
    max_select = models.PositiveSmallIntegerField(default=1)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.name


class ProductAddon(models.Model):
    group = models.ForeignKey(ProductAddonGroup, on_delete=models.CASCADE, related_name="addons")
    name = models.CharField(max_length=80)
    price = models.DecimalField(default=0, **PRICE)
    is_available = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.name


class ProductQuerySet(models.QuerySet):
    def visible(self):
        return self.filter(is_published=True, category__is_active=True)

    def with_from_price(self):
        """from_price: the cheapest way to buy the product, sizes and sale prices included."""
        cheaper = Case(
            When(variations__sale_price__lt=F("variations__price"), then=F("variations__sale_price")),
            default=F("variations__price"),
        )
        own = Case(When(sale_price__lt=F("price"), then=F("sale_price")), default=F("price"))
        # Grouped queries lose the model's own ordering, so it is repeated here.
        return self.annotate(
            from_price=Coalesce(Min(cheaper, filter=Q(variations__is_available=True)), own)
        ).order_by("category__sort_order", "sort_order", "id")

    def for_cards(self):
        return self.select_related("category", "image").prefetch_related("variations", "gallery__asset", "addon_groups")


class Product(Priced, TimeStamped):
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True)
    sku = models.CharField(max_length=40, unique=True, null=True, blank=True)
    summary = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    ingredients = models.TextField(blank=True)
    allergens = models.CharField(max_length=200, blank=True)
    label = models.CharField(max_length=24, blank=True, help_text="Short flag on the photo, such as New.")
    image = picture()

    is_published = models.BooleanField(default=True, db_index=True)
    is_available = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    is_bestseller = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    prep_minutes = models.PositiveSmallIntegerField(null=True, blank=True)

    variation_label = models.CharField(max_length=30, default="Size", blank=True)
    addon_groups = models.ManyToManyField(ProductAddonGroup, blank=True, related_name="products")

    track_stock = models.BooleanField(default=False)
    stock_quantity = models.PositiveIntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=5)

    seo_title = models.CharField(max_length=70, blank=True)
    seo_description = models.CharField(max_length=170, blank=True)

    objects = ProductQuerySet.as_manager()

    class Meta:
        ordering = ["category__sort_order", "sort_order", "id"]

    def __str__(self):
        return self.name

    @property
    def in_stock(self):
        return not self.track_stock or self.stock_quantity > 0

    @property
    def orderable(self):
        if not (self.is_published and self.is_available and self.in_stock and self.category.is_active):
            return False
        sizes = list(self.variations.all())
        return not sizes or any(size.is_available for size in sizes)


class ProductImage(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="gallery")
    asset = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, related_name="+")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]


class ProductVariation(Priced):
    """A size of one product. Its price replaces the product's own price."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variations")
    name = models.CharField(max_length=60)
    detail = models.CharField(max_length=160, blank=True)
    sku = models.CharField(max_length=40, blank=True)
    image = picture()
    is_available = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [models.UniqueConstraint(fields=["product", "name"], name="variation_name_unique")]

    def __str__(self):
        return f"{self.product.name} {self.name}"
