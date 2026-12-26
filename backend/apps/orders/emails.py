from django.conf import settings

from apps.core.mail import send
from apps.core.models import RestaurantSettings, SiteSettings
from apps.core.money import display

STATUS_LINES = {
    "confirmed": "We have your order and it is in the queue.",
    "preparing": "Your food is on the grill.",
    "ready": "Your order is ready.",
    "out_for_delivery": "Your order is on its way to you.",
    "completed": "Your order is complete. Enjoy your meal.",
    "cancelled": "Your order was cancelled. If you already paid, reply to this email and we will sort it out.",
}


def _lines(order):
    def money(value):
        return display(value, order.currency_symbol, order.currency_decimals)

    rows = []
    for item in order.items.all():
        name = f"{item.product_name} ({item.variation_name})" if item.variation_name else item.product_name
        rows.append(f"{item.quantity} x {name}  {money(item.line_total)}")
        rows += [f"    + {a['name']}" for a in item.addons]
    rows.append("")
    rows.append(f"Subtotal  {money(order.subtotal)}")
    if order.discount:
        rows.append(f"Discount {order.coupon_code}  -{money(order.discount)}")
    if order.fulfilment == "delivery":
        rows.append(f"Delivery  {money(order.delivery_fee)}")
    if order.tax:
        rows.append(f"{order.tax_label}{' (included)' if order.tax_inclusive else ''}  {money(order.tax)}")
    rows.append(f"Total  {money(order.total)}")
    return "\n".join(rows)


def _where(order):
    if order.fulfilment == "pickup":
        return "Pickup"
    extra = f"\n{order.delivery_instructions}" if order.delivery_instructions else ""
    return f"Delivery to {order.address}, {order.city}{extra}"


def order_placed(order):
    name = SiteSettings.load().site_name
    pay = "Paid online" if order.payment_status == "paid" else "Pay in cash"
    body = f"{_lines(order)}\n\n{_where(order)}\n{pay}"
    link = f"{settings.SITE_URL}/order/{order.token}"
    send(
        order.email,
        f"{name} order {order.number}",
        f"Hello {order.customer_name},\n\nThank you for your order.\n\n{body}\n\nFollow it here:\n{link}",
    )
    team = RestaurantSettings.load().order_email
    if team:
        notes = f"\n\nNotes: {order.notes}" if order.notes else ""
        send(
            team,
            f"New order {order.number}",
            f"{order.customer_name}, {order.phone}\n\n{body}{notes}\n\n{settings.SITE_URL}/admin/orders/{order.pk}",
        )


def status_changed(order):
    line = STATUS_LINES.get(order.status)
    if line:
        name = SiteSettings.load().site_name
        link = f"{settings.SITE_URL}/order/{order.token}"
        send(order.email, f"{name} order {order.number}: {order.get_status_display()}",
             f"Hello {order.customer_name},\n\n{line}\n\n{link}")
