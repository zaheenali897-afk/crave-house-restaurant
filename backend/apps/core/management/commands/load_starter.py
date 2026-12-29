"""Fills an empty shop with a sample menu, homepage and pictures. Never adds customers, orders or reviews."""
from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog.models import Category, Product, ProductAddon, ProductAddonGroup, ProductImage, ProductVariation
from apps.content.models import HomepageSection, NavLink
from apps.content.section_types import clean_content
from apps.core import starter_data as data
from apps.core.images import create_asset, delete_asset_files
from apps.core.models import DeliverySettings, SiteSettings
from apps.promotions.models import Banner, Coupon, Promotion

FOLDER = Path(settings.BASE_DIR) / "starter"


class Command(BaseCommand):
    help = "Loads the sample menu and homepage into an empty shop."

    def add_arguments(self, parser):
        parser.add_argument("--if-empty", action="store_true", help="Do nothing, without an error, when the shop has content.")

    def handle(self, *args, **options):
        if Product.objects.exists() or HomepageSection.objects.exists():
            if options["if_empty"]:
                self.stdout.write("This shop already has content. Nothing was changed.")
                return
            raise CommandError("This shop already has products or homepage sections. Nothing was changed.")
        self.assets = {}
        try:
            with transaction.atomic():
                self.menu()
                self.homepage()
                self.extras()
        except Exception:
            for asset in self.assets.values():
                delete_asset_files(asset)
            raise
        self.stdout.write(self.style.SUCCESS(f"Loaded {Product.objects.count()} products and {len(self.assets)} pictures."))

    def picture(self, name, alt=""):
        if name not in self.assets:
            path = next(FOLDER.glob(f"{name}.*"), None)
            if not path:
                raise CommandError(f"Missing picture: starter/{name}")
            own = name.startswith("layer-")
            with path.open("rb") as handle:
                self.assets[name] = create_asset(
                    File(handle, name=path.name), title=name.replace("-", " ").capitalize(), alt=alt,
                    credit="Rendered for this site" if own else "Unsplash, temporary",
                )
        return self.assets[name]

    def menu(self):
        groups = {}
        for n, (key, group, addons) in enumerate(data.ADDON_GROUPS):
            groups[key] = ProductAddonGroup.objects.create(sort_order=n, **group)
            ProductAddon.objects.bulk_create(
                ProductAddon(group=groups[key], name=name, price=price, sort_order=i) for i, (name, price) in enumerate(addons)
            )
        for n, (slug, name, text, image, products) in enumerate(data.MENU):
            category = Category.objects.create(slug=slug, name=name, description=text, image=self.picture(image), sort_order=n)
            for i, item in enumerate(products):
                item = dict(item)
                sizes, extras = item.pop("sizes", []), item.pop("addons", [])
                first, *more = item.pop("pictures")
                if sizes:
                    item["price"] = min(size[2] for size in sizes)
                product = Product.objects.create(
                    category=category, image=self.picture(first, item["name"]), sku=f"{slug[:3].upper()}-{i + 1:02}", sort_order=i, **item
                )
                product.addon_groups.set([groups[key] for key in extras])
                ProductImage.objects.bulk_create(
                    ProductImage(product=product, asset=self.picture(p, item["name"]), sort_order=s) for s, p in enumerate(more)
                )
                ProductVariation.objects.bulk_create(
                    ProductVariation(product=product, name=label, detail=detail, price=price, is_default=s == 0, sort_order=s)
                    for s, (label, detail, price) in enumerate(sizes)
                )

    def homepage(self):
        for n, (kind, content) in enumerate(data.HOMEPAGE):
            HomepageSection.objects.create(kind=kind, content=clean_content(kind, self.with_ids(content)), sort_order=n)

    def with_ids(self, value, key=""):
        if isinstance(value, dict):
            return {k: self.with_ids(v, k) for k, v in value.items()}
        if isinstance(value, list):
            return [self.with_ids(v) for v in value]
        if key in ("image", "burger", "detail_image"):
            name, alt = value if isinstance(value, tuple) else (value, "")
            return self.picture(name, alt).pk
        return value

    def extras(self):
        for location, links in data.LINKS.items():
            NavLink.objects.bulk_create(NavLink(location=location, label=a, url=b, sort_order=n) for n, (a, b) in enumerate(links))
        SiteSettings.objects.update_or_create(pk=1, defaults={**data.SITE, "share_image": self.picture("banner-burger")})
        DeliverySettings.objects.update_or_create(pk=1, defaults=data.DELIVERY)
        coupon = Coupon.objects.create(**data.COUPON)
        Promotion.objects.create(coupon=coupon, image=self.picture("cat-combos"), **data.PROMOTION)
        for banner in data.BANNERS:
            image = banner.get("image")
            Banner.objects.create(**{**banner, "image": self.picture(image) if image else None})
