from apps.catalog.serializers import variation_data
from apps.core.images import asset_data


def line_data(line):
    item, product = line.item, line.item.product
    return {
        "id": item.pk,
        "product": {"id": product.pk, "name": product.name, "slug": product.slug, "variation_label": product.variation_label},
        "image": asset_data((item.variation and item.variation.image) or product.image),
        "variation": {"id": item.variation.pk, "name": item.variation.name} if item.variation else None,
        "variations": [variation_data(v) for v in product.variations.all()],
        "addons": [{"id": a.pk, "name": a.name, "price": str(a.price)} for a in line.addons],
        "quantity": item.quantity,
        "unit_price": str(line.unit_price),
        "total": str(line.total),
        "issue": line.issue,
    }


def quote_data(result):
    def text(value):
        return None if value is None else str(value)

    return {
        "fulfilment": result.fulfilment,
        "lines": [line_data(line) for line in result.lines],
        "count": sum(line.item.quantity for line in result.lines),
        "subtotal": text(result.subtotal),
        "discount": text(result.discount),
        "coupon": {"code": result.coupon.code, "issue": result.coupon_issue} if result.coupon else None,
        "delivery_fee": text(result.delivery_fee),
        "free_delivery_gap": text(result.free_delivery_gap),
        "minimum_gap": text(result.minimum_gap),
        "tax": text(result.tax),
        "tax_label": result.settings.tax_label,
        "tax_inclusive": result.settings.tax_inclusive,
        "total": text(result.total),
    }
