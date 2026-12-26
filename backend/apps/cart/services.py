"""The basket and its prices. Every amount a customer sees or pays is worked out here, never in the browser."""
from dataclasses import dataclass, field
from decimal import Decimal

from django.db import transaction

from apps.catalog.models import Product, ProductAddon
from apps.core.exceptions import Problem
from apps.core.models import DeliverySettings, RestaurantSettings
from apps.core.money import ZERO, display, quantize
from apps.promotions.services import coupon_discount

from .models import Cart, CartItem

MAX_QUANTITY = 30
MAX_LINES = 40


def find_cart(request):
    if request.user.is_authenticated:
        return Cart.objects.filter(user=request.user).first()
    cart_id = request.session.get("cart_id")
    return Cart.objects.filter(pk=cart_id, user__isnull=True).first() if cart_id else None


def get_or_create_cart(request):
    cart = find_cart(request)
    if cart:
        return cart
    if request.user.is_authenticated:
        return Cart.objects.get_or_create(user=request.user)[0]
    cart = Cart.objects.create()
    request.session["cart_id"] = cart.pk
    return cart


@transaction.atomic
def adopt_guest_cart(request, user, guest_cart_id):
    """After signing in, lines picked as a guest join the account's basket."""
    request.session.pop("cart_id", None)
    guest = Cart.objects.filter(pk=guest_cart_id, user__isnull=True).first() if guest_cart_id else None
    if not guest:
        return
    own, _ = Cart.objects.get_or_create(user=user)
    for item in guest.items.prefetch_related("addons"):
        addon_ids = [a.pk for a in item.addons.all()]
        twin = find_twin(own, item.product_id, item.variation_id, addon_ids)
        if twin:
            twin.quantity = min(MAX_QUANTITY, twin.quantity + item.quantity)
            twin.save(update_fields=["quantity", "updated_at"])
        else:
            item.cart = own
            item.save(update_fields=["cart", "updated_at"])
    if guest.coupon_id and not own.coupon_id:
        own.coupon_id = guest.coupon_id
        own.save(update_fields=["coupon"])
    guest.delete()


def find_twin(cart, product_id, variation_id, addon_ids, exclude=None):
    wanted = set(addon_ids)
    items = cart.items.filter(product_id=product_id, variation_id=variation_id).prefetch_related("addons")
    for item in items:
        if item.pk != exclude and {a.pk for a in item.addons.all()} == wanted:
            return item
    return None


def _whole(value, message):
    if isinstance(value, bool):
        raise Problem(message)
    try:
        return int(value)
    except (TypeError, ValueError) as exc:
        raise Problem(message) from exc


def clean_quantity(value):
    quantity = _whole(value, "Choose a quantity.")
    if not 1 <= quantity <= MAX_QUANTITY:
        raise Problem(f"Choose between 1 and {MAX_QUANTITY}.", "quantity")
    return quantity


def clean_choice(product, variation_id, addon_ids):
    """Checks a size and extras against what the product really offers."""
    if not product.orderable:
        raise Problem(f"{product.name} is not available right now.", "unavailable")
    sizes = {v.pk: v for v in product.variations.all()}
    variation = None
    if sizes:
        variation = sizes.get(_whole(variation_id, f"Choose a {(product.variation_label or 'size').lower()}."))
        if not variation:
            raise Problem(f"Choose a {(product.variation_label or 'size').lower()}.", "variation")
        if not variation.is_available:
            raise Problem(f"{product.name} in {variation.name} is not available right now.", "unavailable")
    elif variation_id:
        raise Problem("That size does not belong to this product.", "variation")

    if not isinstance(addon_ids or [], list):
        raise Problem("Those extras could not be read.", "addons")
    chosen = {_whole(a, "Those extras could not be read.") for a in addon_ids or []}
    addons = []
    for group in product.addon_groups.all():
        if not group.is_active:
            continue
        picked = [a for a in group.addons.all() if a.pk in chosen]
        for addon in picked:
            if not addon.is_available:
                raise Problem(f"{addon.name} is not available right now.", "unavailable")
        if len(picked) < group.min_select:
            raise Problem(f"{group.name.rstrip(" ?!.:")}: choose at least {group.min_select}.", "addons")
        if len(picked) > group.max_select:
            raise Problem(f"{group.name.rstrip(" ?!.:")}: choose no more than {group.max_select}.", "addons")
        addons += picked
    if {a.pk for a in addons} != chosen:
        raise Problem("One of those extras does not belong to this product.", "addons")
    return variation, addons


def load_product(product_id):
    product = (
        Product.objects.visible()
        .select_related("category")
        .prefetch_related("variations", "addon_groups__addons")
        .filter(pk=_whole(product_id, "Choose a product."))
        .first()
    )
    if not product:
        raise Problem("That product is no longer on the menu.", "unavailable")
    return product


@transaction.atomic
def add_item(cart, product_id, variation_id=None, addon_ids=None, quantity=1):
    product = load_product(product_id)
    quantity = clean_quantity(quantity)
    variation, addons = clean_choice(product, variation_id, addon_ids)
    twin = find_twin(cart, product.pk, variation.pk if variation else None, [a.pk for a in addons])
    if twin:
        twin.quantity = min(MAX_QUANTITY, twin.quantity + quantity)
        twin.save(update_fields=["quantity", "updated_at"])
        return twin
    if cart.items.count() >= MAX_LINES:
        raise Problem("Your basket is full. Check out or remove something first.")
    item = CartItem.objects.create(cart=cart, product=product, variation=variation, quantity=quantity)
    item.addons.set(addons)
    return item


@transaction.atomic
def update_item(item, data):
    if "quantity" in data:
        item.quantity = clean_quantity(data["quantity"])
    if "variation_id" in data or "addon_ids" in data:
        product = load_product(item.product_id)
        current = [a.pk for a in item.addons.all()]
        variation, addons = clean_choice(
            product, data.get("variation_id", item.variation_id), data.get("addon_ids", current)
        )
        item.variation = variation
        ids = [a.pk for a in addons]
        twin = find_twin(item.cart, product.pk, variation.pk if variation else None, ids, exclude=item.pk)
        if twin:
            item.quantity = min(MAX_QUANTITY, item.quantity + twin.quantity)
            twin.delete()
        item.addons.set(addons)
    item.save()
    return item


@dataclass
class Line:
    item: CartItem
    addons: list
    unit_price: Decimal
    total: Decimal
    issue: str = ""


@dataclass
class Quote:
    settings: RestaurantSettings
    fulfilment: str
    lines: list = field(default_factory=list)
    subtotal: Decimal = ZERO
    discount: Decimal = ZERO
    coupon: object = None
    coupon_issue: str = ""
    delivery_fee: Decimal = ZERO
    free_delivery_gap: Decimal | None = None
    tax: Decimal = ZERO
    total: Decimal = ZERO
    minimum_gap: Decimal = ZERO

    @property
    def issues(self):
        return [line.issue for line in self.lines if line.issue]


def _line(item, taken, settings):
    product, addons = item.product, list(item.addons.all())
    unit = (item.variation or product).current_price + sum((a.price for a in addons), ZERO)
    unit = quantize(unit, settings.currency_decimals)
    issue = ""
    try:
        clean_choice(product, item.variation_id, [a.pk for a in addons])
    except Problem as exc:
        issue = str(exc.detail)
    if not issue and product.track_stock:
        taken[product.pk] = taken.get(product.pk, 0) + item.quantity
        if taken[product.pk] > product.stock_quantity:
            issue = f"Only {product.stock_quantity} {product.name} left."
    return Line(item, addons, unit, unit * item.quantity, issue)


def quote(cart, fulfilment="delivery"):
    """Prices a basket from the database: lines, code, delivery, tax and total."""
    settings, delivery = RestaurantSettings.load(), DeliverySettings.load()
    if fulfilment == "delivery" and not delivery.delivery_enabled and delivery.pickup_enabled:
        fulfilment = "pickup"
    elif fulfilment == "pickup" and not delivery.pickup_enabled:
        fulfilment = "delivery"
    result = Quote(settings=settings, fulfilment=fulfilment)
    if cart is None:
        return result
    items = cart.items.select_related(
        "product__category", "product__image", "variation__image"
    ).prefetch_related("addons", "product__variations", "product__addon_groups__addons")
    taken = {}
    result.lines = [_line(item, taken, settings) for item in items]
    if not result.lines:
        return result
    result.subtotal = sum((line.total for line in result.lines), ZERO)

    if cart.coupon_id:
        result.coupon = cart.coupon
        pairs = [(line.item.product, line.total) for line in result.lines]
        result.discount, result.coupon_issue = coupon_discount(cart.coupon, pairs, result.subtotal, settings)
    goods = result.subtotal - result.discount

    if fulfilment == "delivery":
        threshold = delivery.free_delivery_threshold
        free = threshold is not None and goods >= threshold
        result.delivery_fee = ZERO if free else quantize(delivery.delivery_fee, settings.currency_decimals)
        if threshold is not None and not free and delivery.delivery_fee > 0:
            result.free_delivery_gap = threshold - goods
        result.minimum_gap = max(ZERO, delivery.minimum_order_amount - result.subtotal)

    base = goods + result.delivery_fee
    if settings.tax_enabled and settings.tax_rate > 0:
        rate = settings.tax_rate / 100
        tax = base - base / (1 + rate) if settings.tax_inclusive else base * rate
        result.tax = quantize(tax, settings.currency_decimals)
    result.total = base if settings.tax_inclusive else base + result.tax
    return result


def minimum_message(result):
    gap = display(result.minimum_gap, result.settings.currency_symbol, result.settings.currency_decimals)
    return f"Add {gap} more to reach the minimum for delivery."
