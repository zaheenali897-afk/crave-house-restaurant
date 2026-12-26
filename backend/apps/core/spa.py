"""Serves the built React app with the right title, description, share card and structured data per page."""
import json
import re

from django.conf import settings
from django.http import HttpResponse
from django.utils.html import escape
from django.views.decorators.csrf import ensure_csrf_cookie

from apps.catalog.models import Category, Product

from .hours import DAYS
from .models import RestaurantSettings, SiteSettings

PAGES = re.compile(r"^/(cart|checkout|order/[0-9a-f-]+|login|signup|forgot-password|reset-password/.+|account(/.*)?|admin(/.*)?)?/?$")
PRIVATE = re.compile(r"^/(cart|checkout|order|login|signup|forgot-password|reset-password|account|admin)")
SCHEMA_DAYS = dict(zip(DAYS, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], strict=True))


def absolute(url):
    return url if url.startswith("http") else f"{settings.SITE_URL}{url}"


def describe(path, query):
    """(status, title, description, picture, structured data) for a path."""
    site = SiteSettings.load()
    share = site.share_image
    default = site.seo_title or site.site_name
    if path in ("", "/"):
        return 200, default, site.seo_description, share, restaurant_schema(site)
    if path.rstrip("/") == "/menu":
        category = Category.objects.filter(slug=query.get("category", ""), is_active=True).first()
        if category:
            title = category.seo_title or f"{category.name} | {site.site_name}"
            return 200, title, category.seo_description or category.description, category.image or share, None
        return 200, site.menu_seo_title or f"Menu | {site.site_name}", site.menu_seo_description, share, None
    if path.startswith("/menu/"):
        product = Product.objects.visible().select_related("image").filter(slug=path[6:].strip("/")).first()
        if product:
            title = product.seo_title or f"{product.name} | {site.site_name}"
            text = product.seo_description or product.summary
            return 200, title, text, product.image or share, product_schema(product)
        return 404, f"Not found | {site.site_name}", "", share, None
    return (200 if PAGES.match(path) else 404), default, site.seo_description, share, None


def restaurant_schema(site):
    info = RestaurantSettings.load()
    data = {
        "@context": "https://schema.org",
        "@type": "FastFoodRestaurant",
        "name": site.site_name,
        "url": settings.SITE_URL,
        "hasMenu": f"{settings.SITE_URL}/menu",
        "currenciesAccepted": info.currency_code,
        "openingHoursSpecification": [
            {"@type": "OpeningHoursSpecification", "dayOfWeek": SCHEMA_DAYS[d], "opens": h["open"], "closes": h["close"]}
            for d, h in info.opening_hours.items()
            if not h.get("closed")
        ],
    }
    if info.phone:
        data["telephone"] = info.phone
    if info.address:
        data["address"] = {"@type": "PostalAddress", "streetAddress": info.address, "addressLocality": info.city}
    return data


def product_schema(product):
    info = RestaurantSettings.load()
    price = Product.objects.with_from_price().get(pk=product.pk).from_price
    data = {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": product.name,
        "description": product.summary,
        "offers": {
            "@type": "Offer",
            "price": str(price),
            "priceCurrency": info.currency_code,
            "availability": f"https://schema.org/{'InStock' if product.orderable else 'OutOfStock'}",
        },
    }
    if product.image:
        data["image"] = absolute(product.image.file.url)
    return data


def head_tags(path, title, description, picture, schema, indexable):
    canonical = f"{settings.SITE_URL}{path if path != '/' else ''}"
    tags = [
        f"<title>{escape(title)}</title>",
        f'<link rel="canonical" href="{escape(canonical)}">',
        f'<meta property="og:title" content="{escape(title)}">',
        f'<meta property="og:url" content="{escape(canonical)}">',
        '<meta property="og:type" content="website">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    if description:
        tags.append(f'<meta name="description" content="{escape(description)}">')
        tags.append(f'<meta property="og:description" content="{escape(description)}">')
    if picture:
        tags.append(f'<meta property="og:image" content="{escape(absolute(picture.file.url))}">')
    if not indexable:
        tags.append('<meta name="robots" content="noindex">')
    if schema:
        body = json.dumps(schema).replace("<", "\\u003c")
        tags.append(f'<script type="application/ld+json">{body}</script>')
    return "\n    ".join(tags)


@ensure_csrf_cookie
def index(request):
    shell = settings.FRONTEND_DIST / "index.html"
    if not shell.exists():
        return HttpResponse(
            "The frontend has not been built. Run: cd frontend && npm install && npm run build", status=503,
            content_type="text/plain",
        )
    site = SiteSettings.load()
    status, title, description, picture, schema = describe(request.path, request.GET)
    indexable = site.allow_indexing and status == 200 and not PRIVATE.match(request.path)
    if site.maintenance_mode and not request.path.startswith(("/admin", "/login")):
        status, indexable = 503, False
    tags = head_tags(request.path, title, description, picture, schema, indexable)
    html = re.sub(r"<!--seo-->.*?<!--/seo-->", lambda _: tags, shell.read_text(), flags=re.S)
    response = HttpResponse(html, status=status)
    response["Cache-Control"] = "no-cache"
    return response


def robots(request):
    if not SiteSettings.load().allow_indexing:
        body = "User-agent: *\nDisallow: /\n"
    else:
        blocked = "\n".join(f"Disallow: /{p}" for p in ("admin", "account", "cart", "checkout", "order", "api"))
        body = f"User-agent: *\n{blocked}\n\nSitemap: {settings.SITE_URL}/sitemap.xml\n"
    return HttpResponse(body, content_type="text/plain")


def sitemap(request):
    urls = ["/", "/menu"]
    urls += [f"/menu?category={slug}" for slug in Category.objects.filter(is_active=True).values_list("slug", flat=True)]
    urls += [f"/menu/{slug}" for slug in Product.objects.visible().values_list("slug", flat=True)]
    items = "".join(f"<url><loc>{escape(settings.SITE_URL + u)}</loc></url>" for u in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{items}</urlset>'
    return HttpResponse(xml, content_type="application/xml")
