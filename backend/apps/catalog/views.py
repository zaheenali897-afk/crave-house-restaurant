from django.db.models import Avg, Count, Q
from rest_framework.generics import ListAPIView, get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.reviews.serializers import PublicReviewSerializer

from .models import Category, Product
from .serializers import CategorySerializer, ProductCardSerializer, ProductDetailSerializer

SORTS = {
    "price": ["from_price", "id"],
    "-price": ["-from_price", "id"],
    "name": ["name", "id"],
    "newest": ["-created_at", "-id"],
    "bestselling": ["-is_bestseller", "category__sort_order", "sort_order", "id"],
}


class CategoryListView(ListAPIView):
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return (
            Category.objects.filter(is_active=True)
            .select_related("image")
            .annotate(product_count=Count("products", filter=Q(products__is_published=True)))
            .order_by("sort_order", "id")
        )


def search_products(queryset, params):
    """Search, filters and sorting shared by the menu page and the search box."""
    for word in params.get("q", "").split()[:6]:
        queryset = queryset.filter(
            Q(name__icontains=word) | Q(summary__icontains=word) | Q(ingredients__icontains=word)
            | Q(category__name__icontains=word)
        )
    if params.get("category"):
        queryset = queryset.filter(category__slug=params["category"])
    if params.get("available") == "1":
        queryset = queryset.filter(is_available=True).exclude(track_stock=True, stock_quantity=0)
    if params.get("featured") == "1":
        queryset = queryset.filter(is_featured=True)
    if params.get("bestseller") == "1":
        queryset = queryset.filter(is_bestseller=True)
    if params.get("max_price", "").isdigit():
        queryset = queryset.filter(from_price__lte=int(params["max_price"]))
    if params.get("sale") == "1":
        cards = [p.pk for p in queryset if p.on_sale or any(v.on_sale and v.is_available for v in p.variations.all())]
        queryset = queryset.filter(pk__in=cards)
    return queryset.order_by(*SORTS.get(params.get("sort"), ["category__sort_order", "sort_order", "id"]))


class ProductListView(ListAPIView):
    serializer_class = ProductCardSerializer

    def get_queryset(self):
        return search_products(Product.objects.visible().with_from_price().for_cards(), self.request.query_params)


class ProductDetailView(APIView):
    def get(self, request, slug):
        products = Product.objects.visible().with_from_price().for_cards()
        product = get_object_or_404(
            products.prefetch_related("addon_groups__addons", "variations__image"), slug=slug
        )
        approved = product.reviews.filter(status="approved")
        # What people add to it: popular dishes from the rest of the menu, one per category, then more of the same.
        others = products.exclude(category=product.category).filter(is_available=True)
        related = list({p.category_id: p for p in others.filter(is_bestseller=True)}.values())[:4]
        if len(related) < 4:
            same = products.filter(category=product.category).exclude(pk=product.pk)
            related += same[: 4 - len(related)]
        return Response(
            {
                "product": ProductDetailSerializer(product).data,
                "related": ProductCardSerializer(related, many=True).data,
                "reviews": PublicReviewSerializer(approved[:20], many=True).data,
                "rating": approved.aggregate(average=Avg("rating"), count=Count("id")),
            }
        )
