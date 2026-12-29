"""Fills an empty shop with a sample menu, homepage and pictures. Never adds customers, orders or reviews."""
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog.models import Category, Product, ProductAddon, ProductAddonGroup, ProductImage, ProductVariation
from apps.content.models import HomepageSection, NavLink
from apps.content.section_types import clean_content
from apps.core import starter_data as data
from apps.core.images import create_asset, delete_asset_files, starter_asset, starter_files
from apps.core.models import DeliverySettings, SiteSettings
from apps.promotions.models import Banner, Coupon, Promotion

FOLDER = Path(settings.BASE_DIR) / "starter"


class Command(BaseCommand):
    help = "Loads the sample menu and homepage into an empty shop."

    def add_arguments(self, parser):
        parser.add_argument("--if-empty", action="store_true", help="Do nothing, without an error, when the shop has content.")

        parser.add_argument("--uploaded", action="store_true", help="Use the starter folder already in the bucket.")
        parser.add_argument("--export", metavar="FOLDER", help="Only write the WebP files to FOLDER, to upload by hand.")

    def handle(self, *args, **options):
        if options["export"]:
            return self.export(Path(options["export"]))
        if Product.objects.exists() or HomepageSection.objects.exists():
            if options["if_empty"]:
                self.stdout.write("This shop already has content. Nothing was changed.")
                return
            raise CommandError("This shop already has products or homepage sections. Nothing was changed.")
        self.assets, self.uploaded = {}, options["uploaded"]
        try:
            with transaction.atomic():
                self.menu()
                self.homepage()
                self.extras()
                if self.uploaded:
                    self.check_bucket()
        except Exception:
            for asset in [] if self.uploaded else self.assets.values():
                delete_asset_files(asset)
            raise
        self.stdout.write(self.style.SUCCESS(f"Loaded {Product.objects.count()} products and {len(self.assets)} pictures."))

    def picture(self, name, alt=""):
        if name not in self.assets:
            path = next(FOLDER.glob(f"{name}.*"), None)
            if not path:
                raise CommandError(f"Missing picture: starter/{name}")
            about = {
                "title": name.replace("-", " ").capitalize(), "alt": alt,
                "credit": "Rendered for this site" if name.startswith("layer-") else "Unsplash, temporary",
            }
            with path.open("rb") as handle:
                if self.uploaded:
                    self.assets[name] = starter_asset(handle, name, **about)
                    self.assets[name].save()
                else:
                    self.assets[name] = create_asset(File(handle, name=path.name), **about)
        return self.assets[name]

    def export(self, folder):
        count = 0
        for path in sorted(FOLDER.glob("*.*")):
            if path.suffix in (".jpg", ".webp"):
                with path.open("rb") as handle:
                    for name, data_ in starter_files(handle, path.stem):
                        (folder / name).parent.mkdir(parents=True, exist_ok=True)
                        (folder / name).write_bytes(data_)
                        count += 1
        self.stdout.write(self.style.SUCCESS(f"Wrote {count} WebP files."))

    def check_bucket(self):
        """Nothing is saved unless every picture opens at its public address."""
        paths = [p for a in self.assets.values() for p in (a.file.name, *(v["path"] for v in a.variants))]
        with ThreadPoolExecutor(8) as pool:
            missing = [path for path, found in zip(paths, pool.map(self.is_public, paths)) if not found]
        if missing:
            raise CommandError(
                f"{len(missing)} of {len(paths)} pictures are not in the bucket, such as {', '.join(missing[:3])}. "
                "Upload the starter folder first. Nothing was changed."
            )

    @staticmethod
    def is_public(path):
        try:
            with urllib.request.urlopen(default_storage.url(path), timeout=20) as reply:
                return reply.headers.get_content_type() == "image/webp"
        except urllib.error.HTTPError as error:
            if error.code in (400, 404):  # Supabase answers 400 for a missing file
                return False
            raise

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
