from decimal import Decimal

from apps.core.money import ZERO, display, quantize

from .models import Coupon


def coupon_discount(coupon, lines, subtotal, settings):
    """(discount, reason it does not apply). Lines are (product, line_total) pairs."""
    problem = coupon.why_unusable()
    if problem:
        return ZERO, problem
    if subtotal < coupon.minimum_order:
        amount = display(coupon.minimum_order, settings.currency_symbol, settings.currency_decimals)
        return ZERO, f"This code needs an order of at least {amount}."
    products = {p.pk for p in coupon.products.all()}
    categories = {c.pk for c in coupon.categories.all()}
    eligible = sum(
        (
            total
            for product, total in lines
            if not (products or categories) or product.pk in products or product.category_id in categories
        ),
        ZERO,
    )
    if eligible <= 0:
        return ZERO, "Nothing in your basket qualifies for this code."
    if coupon.kind == Coupon.Kind.PERCENT:
        amount = eligible * min(coupon.value, Decimal(100)) / 100
    else:
        amount = min(coupon.value, eligible)
    return quantize(amount, settings.currency_decimals), ""
