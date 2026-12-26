from django.db import transaction
from django.db.models import Count, F, Q
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.catalog.models import Category, Product, ProductAddonGroup, ProductImage, ProductVariation
from apps.core import activity
from apps.core.exceptions import Problem
from apps.core.pagination import PagePagination

from ..serializers import (
    AddonGroupSerializer, CategoryAdminSerializer, ProductAdminSerializer, ProductRowSerializer, unique_slug,
)
from .base import ManagedViewSet


class CategoryViewSet(ManagedViewSet):
    serializer_class = CategoryAdminSerializer
    noun, page = "category", "/admin/categories"

    def get_queryset(self):
        return Category.objects.select_related("image").annotate(product_count=Count("products")).order_by("sort_order", "id")


class AddonGroupViewSet(ManagedViewSet):
    serializer_class = AddonGroupSerializer
    queryset = ProductAddonGroup.objects.prefetch_related("addons")
    noun, page = "add-on group", "/admin/addons"


class ProductViewSet(ManagedViewSet):
    pagination_class = PagePagination
    noun, page = "product", "/admin/products"
    FLAGS = {"is_published", "is_available", "is_featured", "is_bestseller"}

    def get_serializer_class(self):
        return ProductRowSerializer if self.action == "list" else ProductAdminSerializer

    def get_queryset(self):
        products = Product.objects.select_related("category", "image")
        if self.action != "list":
            return products
        products = products.with_from_price().prefetch_related("variations")
        params = self.request.query_params
        if params.get("q"):
            products = products.filter(Q(name__icontains=params["q"]) | Q(sku__icontains=params["q"]))
        if params.get("category", "").isdigit():
            products = products.filter(category_id=params["category"])
        state = params.get("state")
        if state in ("published", "hidden"):
            products = products.filter(is_published=state == "published")
        elif state == "unavailable":
            products = products.filter(Q(is_available=False) | Q(track_stock=True, stock_quantity=0))
        elif state == "low":
            products = products.filter(track_stock=True, stock_quantity__lte=F("low_stock_threshold"))
        elif state in ("featured", "bestseller"):
            products = products.filter(**{f"is_{state}": True})
        return products

    @action(detail=True, methods=["post"])
    def flag(self, request, pk=None):
        product, name = self.get_object(), request.data.get("name")
        if name not in self.FLAGS or not isinstance(request.data.get("value"), bool):
            raise Problem("That switch does not exist.")
        setattr(product, name, request.data["value"])
        product.save(update_fields=[name, "updated_at"])
        word = name.removeprefix("is_").replace("bestseller", "best seller")
        self.note(f"Turned {word} {'on' if request.data['value'] else 'off'} for", product)
        return Response({"ok": True})

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def duplicate(self, request, pk=None):
        source = self.get_object()
        groups, gallery, sizes = list(source.addon_groups.all()), list(source.gallery.all()), list(source.variations.all())
        copy = source
        copy.pk, copy._state.adding = None, True
        copy.name = f"{source.name} copy"[:120]
        copy.slug, copy.sku, copy.is_published = unique_slug(Product, "", copy.name), None, False
        copy.save()
        copy.addon_groups.set(groups)
        ProductImage.objects.bulk_create(ProductImage(product=copy, asset=g.asset, sort_order=g.sort_order) for g in gallery)
        for size in sizes:
            size.pk, size._state.adding, size.product, size.sku = None, True, copy, ""
        ProductVariation.objects.bulk_create(sizes)
        activity.log(request.user, f"Duplicated product {copy.name}", self.page)
        return Response({"id": copy.pk}, status=201)
