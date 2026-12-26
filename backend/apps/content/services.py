from apps.catalog.models import Product
from apps.catalog.serializers import ProductCardSerializer
from apps.core.images import asset_data
from apps.core.models import MediaAsset
from apps.promotions.models import Banner, Promotion
from apps.promotions.serializers import BannerSerializer, PromotionSerializer
from apps.reviews.models import Review
from apps.reviews.serializers import PublicReviewSerializer

from .models import HomepageSection
from .section_types import image_ids, with_pictures


def cards(limit, **filters):
    products = Product.objects.visible().with_from_price().for_cards().filter(**filters)
    return ProductCardSerializer(products[:limit], many=True).data


def section_records(section):
    """Database records a section shows next to its own words. None means: nothing to show, leave it out."""
    content = section.content
    limit = content.get("limit") or 4
    if section.kind == "featured":
        return cards(limit, is_featured=True) or None
    if section.kind == "bestsellers":
        return cards(limit, is_bestseller=True) or None
    if section.kind == "combos":
        return cards(limit, category__slug=content.get("category", "")) or None
    if section.kind == "offers":
        promotions = Promotion.objects.live().select_related("image", "coupon")
        return PromotionSerializer(promotions, many=True).data or None
    if section.kind == "banners":
        banners = Banner.objects.live().filter(placement=Banner.Placement.HOME).select_related("image")
        return BannerSerializer(banners, many=True).data or None
    if section.kind == "reviews":
        reviews = Review.objects.filter(status="approved", is_featured=True).select_related("product")[:12]
        return PublicReviewSerializer(reviews, many=True).data or None
    return []


def homepage():
    sections = list(HomepageSection.objects.filter(is_visible=True))
    ids = set().union(*(image_ids(s.content) for s in sections)) if sections else set()
    pictures = {a.pk: asset_data(a) for a in MediaAsset.objects.filter(pk__in=ids)}
    page = []
    for section in sections:
        records = section_records(section)
        if records is None:
            continue
        page.append(
            {"id": section.pk, "kind": section.kind, "content": with_pictures(section.content, pictures), "records": records}
        )
    return page
