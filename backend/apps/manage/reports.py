"""Dashboard numbers, straight from the orders table. Revenue counts paid orders that were not cancelled."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Product
from apps.core.images import asset_data
from apps.core.models import ActivityLog, RestaurantSettings
from apps.core.money import quantize
from apps.orders.models import Order, OrderItem
from apps.reviews.models import Review

EARNED = Q(payment_status="paid") & ~Q(status="cancelled")


def restaurant_zone():
    return ZoneInfo(RestaurantSettings.load().timezone)


def day_range(day):
    """Start and end of a calendar day where the restaurant is."""
    start = datetime(day.year, day.month, day.day, tzinfo=restaurant_zone())
    return start, start + timedelta(days=1)


def totals(orders):
    row = orders.aggregate(
        revenue=Sum("total", filter=EARNED),
        orders=Count("id"),
        paid=Count("id", filter=EARNED),
        pending=Count("id", filter=Q(status="pending")),
        completed=Count("id", filter=Q(status="completed")),
        cancelled=Count("id", filter=Q(status="cancelled")),
    )
    revenue = row["revenue"] or 0
    return {
        **row,
        "revenue": str(quantize(revenue, 2)),
        "average_order": str(quantize(revenue / row["paid"], 2)) if row["paid"] else "0",
    }


def daily(orders, first_day, days):
    zone = restaurant_zone()
    rows = {
        r["day"]: r
        for r in orders.annotate(day=TruncDate("created_at", tzinfo=zone)).values("day").order_by("day")
        .annotate(orders=Count("id"), revenue=Sum("total", filter=EARNED))
    }
    series = []
    for offset in range(days):
        day = first_day + timedelta(days=offset)
        row = rows.get(day, {})
        series.append({"day": day.isoformat(), "orders": row.get("orders", 0), "revenue": str(quantize(row.get("revenue") or 0, 2))})
    return series


def overview(days):
    today = timezone.now().astimezone(restaurant_zone()).date()
    first_day = today - timedelta(days=days - 1)
    start = day_range(first_day)[0]
    current = Order.objects.filter(created_at__gte=start)
    previous = Order.objects.filter(created_at__gte=start - timedelta(days=days), created_at__lt=start)

    best = (
        OrderItem.objects.filter(order__in=current).exclude(order__status="cancelled").values("product_id", "product_name")
        .annotate(sold=Sum("quantity"), revenue=Sum("line_total")).order_by("-sold")[:6]
    )
    pictures = {p.pk: asset_data(p.image) for p in Product.objects.filter(pk__in=[b["product_id"] for b in best]).select_related("image")}
    alerts = Product.objects.filter(is_published=True).filter(
        Q(is_available=False) | Q(track_stock=True, stock_quantity__lte=F("low_stock_threshold"))
    )
    return {
        "days": days,
        "totals": totals(current),
        "previous": totals(previous),
        "all_time": totals(Order.objects.all()),
        "customers": User.objects.filter(role=User.Role.CUSTOMER).count(),
        "new_customers": User.objects.filter(role=User.Role.CUSTOMER, created_at__gte=start).count(),
        "waiting_reviews": Review.objects.filter(status="pending").count(),
        "series": daily(current, first_day, days),
        "best_sellers": [{**b, "revenue": str(quantize(b["revenue"], 2)), "image": pictures.get(b["product_id"])} for b in best],
        "alerts": [
            {"id": p.pk, "name": p.name, "is_available": p.is_available, "track_stock": p.track_stock, "stock": p.stock_quantity}
            for p in alerts[:8]
        ],
        "activity": [
            {"id": a.pk, "message": a.message, "link": a.link, "actor": a.actor.name if a.actor else "", "at": a.created_at}
            for a in ActivityLog.objects.select_related("actor")[:10]
        ],
    }


def setup_steps():
    """What a new restaurant still has to fill in before opening."""
    info = RestaurantSettings.load()
    return [
        {"label": "Add your phone number", "done": bool(info.phone), "link": "/admin/settings/restaurant"},
        {"label": "Add your address", "done": bool(info.address), "link": "/admin/settings/restaurant"},
        {"label": "Choose where new orders are emailed", "done": bool(info.order_email), "link": "/admin/settings/restaurant"},
        {"label": "Publish at least one product", "done": Product.objects.visible().exists(), "link": "/admin/products"},
    ]
