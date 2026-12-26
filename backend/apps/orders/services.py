"""Placing orders and moving them along. Views call these; nothing else changes an order."""
import secrets

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.cart.models import Cart
from apps.cart.services import minimum_message, quote
from apps.catalog.models import Product
from apps.core.exceptions import Conflict, Problem
from apps.core.models import DeliverySettings, RestaurantSettings
from apps.promotions.models import Coupon

from . import emails, workflow
from .gateways import get_gateway, online_payment_available, to_minor
from .models import Order, OrderEvent, OrderItem, Payment

ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # no 0/O or 1/I/L, it gets read out over the phone


def new_number():
    while True:
        number = "CH-" + "".join(secrets.choice(ALPHABET) for _ in range(6))
        if not Order.objects.filter(number=number).exists():
            return number


def _check_open(restaurant, delivery, data):
    from apps.core.views import taking_orders

    if not taking_orders(restaurant):
        raise Problem("We are not taking orders right now. Please come back during opening hours.", "closed")
    if data["fulfilment"] == "delivery":
        if not delivery.delivery_enabled:
            raise Problem("Delivery is switched off right now.", errors={"fulfilment": "Delivery is switched off."})
        cities = {c.strip().lower() for c in delivery.cities}
        if cities and data["city"].strip().lower() not in cities:
            text = f"We deliver in {', '.join(delivery.cities)}."
            raise Problem(text, errors={"city": text})
    elif not delivery.pickup_enabled:
        raise Problem("Pickup is switched off right now.", errors={"fulfilment": "Pickup is switched off."})
    allowed = delivery.cash_enabled if data["payment_method"] == "cash" else online_payment_available(delivery)
    if not allowed:
        text = "That way of paying is not available."
        raise Problem(text, errors={"payment_method": text})


@transaction.atomic
def place_order(cart, data, user=None):
    """Turns a basket into an order in one database transaction, or changes nothing at all."""
    restaurant, delivery = RestaurantSettings.load(), DeliverySettings.load()
    _check_open(restaurant, delivery, data)
    # The lock makes a double-clicked button wait, then find an empty basket.
    cart = Cart.objects.select_for_update().filter(pk=cart.pk).first() if cart else None
    if not cart or not cart.items.exists():
        raise Problem("Your basket is empty.", "empty")
    product_ids = sorted(set(cart.items.values_list("product_id", flat=True)))
    list(Product.objects.select_for_update().filter(pk__in=product_ids).order_by("pk"))
    if cart.coupon_id:
        cart.coupon = Coupon.objects.select_for_update().get(pk=cart.coupon_id)

    result = quote(cart, data["fulfilment"])
    if result.issues:
        raise Conflict(result.issues[0], "unavailable")
    if result.coupon_issue:
        raise Conflict(f"{result.coupon.code}: {result.coupon_issue}", "coupon")
    if result.minimum_gap > 0:
        raise Problem(minimum_message(result), "minimum")
    if data["expected_total"] != result.total:
        raise Conflict("Prices changed since you opened this page. Check the new total and order again.", "price_changed")

    is_delivery = result.fulfilment == "delivery"
    slowest = max((line.item.product.prep_minutes or 0) for line in result.lines)
    base_minutes = delivery.delivery_minutes if is_delivery else delivery.pickup_minutes
    order = Order.objects.create(
        number=new_number(),
        user=user,
        fulfilment=result.fulfilment,
        customer_name=data["name"],
        email=data["email"],
        phone=data["phone"],
        address=data["address"] if is_delivery else "",
        city=data["city"] if is_delivery else "",
        delivery_instructions=data["delivery_instructions"] if is_delivery else "",
        notes=data["notes"],
        subtotal=result.subtotal,
        discount=result.discount,
        coupon=result.coupon,
        coupon_code=result.coupon.code if result.coupon else "",
        delivery_fee=result.delivery_fee,
        tax=result.tax,
        tax_label=restaurant.tax_label if restaurant.tax_enabled else "",
        tax_inclusive=restaurant.tax_inclusive,
        total=result.total,
        currency_code=restaurant.currency_code,
        currency_symbol=restaurant.currency_symbol,
        currency_decimals=restaurant.currency_decimals,
        payment_method=data["payment_method"],
        estimated_minutes=max(base_minutes, slowest),
    )
    for line in result.lines:
        product, size = line.item.product, line.item.variation
        OrderItem.objects.create(
            order=order,
            product=product,
            variation=size,
            product_name=product.name,
            variation_name=size.name if size else "",
            sku=(size.sku if size else "") or product.sku or "",
            addons=[{"name": a.name, "price": str(a.price)} for a in line.addons],
            image=(size.image if size else None) or product.image,
            unit_price=line.unit_price,
            quantity=line.item.quantity,
            line_total=line.total,
            stock_taken=product.track_stock,
        )
        if product.track_stock:
            Product.objects.filter(pk=product.pk).update(stock_quantity=F("stock_quantity") - line.item.quantity)
    if result.coupon:
        Coupon.objects.filter(pk=result.coupon.pk).update(used_count=F("used_count") + 1)
    OrderEvent.objects.create(order=order, kind="status", status=order.status, message="Order placed")
    cart.items.all().delete()
    cart.coupon = None
    cart.save(update_fields=["coupon", "updated_at"])
    if order.payment_method == Order.Method.CASH:
        transaction.on_commit(lambda: emails.order_placed(order))
    return order


# --- payments ---------------------------------------------------------------


def start_online_payment(order):
    """A fresh payment page for an unpaid online order. Any earlier page is settled first."""
    if order.payment_method != Order.Method.ONLINE or order.status == Order.Status.CANCELLED:
        raise Problem("This order cannot be paid online.")
    if refresh_online_payment(order).payment_status == Order.PaymentStatus.PAID:
        raise Problem("This order is already paid.", "paid")
    if order.status == Order.Status.CANCELLED:
        raise Problem("This order was cancelled because the payment page expired. Please order again.")
    gateway = get_gateway()
    for old in order.payments.filter(status=Payment.Status.PENDING, provider=gateway.name):
        gateway.close(old.session_id)
        Payment.objects.filter(pk=old.pk).update(status=Payment.Status.FAILED)
    session_id, url = gateway.start(order, f"{settings.SITE_URL}/order/{order.token}")
    Payment.objects.create(
        order=order, provider=gateway.name, amount=order.total, currency_code=order.currency_code, session_id=session_id
    )
    return url


def refresh_online_payment(order):
    """Asks the gateway about a payment that is still open and records the answer."""
    payment = order.payments.filter(status=Payment.Status.PENDING).exclude(session_id="").first()
    if payment:
        apply_gateway_result(get_gateway().check(payment.session_id))
        order.refresh_from_db()
    return order


@transaction.atomic
def apply_gateway_result(result):
    """The only place an online order becomes paid. Amount and currency must match to the last unit."""
    payment = Payment.objects.filter(session_id=result.session_id).first()
    if not payment:
        return
    order = Order.objects.select_for_update().get(pk=payment.order_id)
    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.status in (Payment.Status.PAID, Payment.Status.REFUNDED):
        return
    if result.paid:
        expected = to_minor(payment.amount, payment.currency_code)
        if result.amount_minor != expected or result.currency != payment.currency_code.upper():
            OrderEvent.objects.create(
                order=order, kind="payment", message="The gateway reported a different amount. Not marked as paid."
            )
            return
        payment.status = Payment.Status.PAID
        payment.transaction_id = result.transaction_id
        payment.verified_at = timezone.now()
        payment.save()
        order.payment_status = Order.PaymentStatus.PAID
        order.save(update_fields=["payment_status", "updated_at"])
        note = "Payment confirmed by the gateway"
        if order.status == Order.Status.CANCELLED:
            note += " after the order was cancelled. Please refund it."
        OrderEvent.objects.create(order=order, kind="payment", status="paid", message=note)
        transaction.on_commit(lambda: emails.order_placed(order))
    elif result.expired and payment.status == Payment.Status.PENDING:
        payment.status = Payment.Status.FAILED
        payment.save(update_fields=["status", "updated_at"])
        order.payment_status = Order.PaymentStatus.FAILED
        order.save(update_fields=["payment_status", "updated_at"])
        OrderEvent.objects.create(order=order, kind="payment", status="failed", message="The payment page expired unpaid")
        if order.status == Order.Status.PENDING:
            _cancel(order, None, "Not paid in time")


@transaction.atomic
def record_cash(order, actor):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.payment_method != Order.Method.CASH:
        raise Problem("This order is paid online. The gateway sets its payment status.")
    if order.payment_status == Order.PaymentStatus.PAID:
        raise Problem("Cash is already recorded for this order.")
    if order.status == Order.Status.CANCELLED:
        raise Problem("This order is cancelled.")
    Payment.objects.create(
        order=order, provider="cash", status=Payment.Status.PAID, amount=order.total,
        currency_code=order.currency_code, verified_at=timezone.now(), recorded_by=actor,
    )
    order.payment_status = Order.PaymentStatus.PAID
    order.save(update_fields=["payment_status", "updated_at"])
    OrderEvent.objects.create(order=order, kind="payment", status="paid", message="Cash collected", actor=actor)
    return order


@transaction.atomic
def refund(order, actor):
    order = Order.objects.select_for_update().get(pk=order.pk)
    payment = order.payments.select_for_update().filter(status=Payment.Status.PAID).first()
    if not payment:
        raise Problem("There is no payment to refund.")
    if payment.provider != "cash":
        get_gateway().refund(payment)
    payment.status = Payment.Status.REFUNDED
    payment.save(update_fields=["status", "updated_at"])
    order.payment_status = Order.PaymentStatus.REFUNDED
    order.save(update_fields=["payment_status", "updated_at"])
    how = "Cash returned to the customer" if payment.provider == "cash" else "Refunded through the gateway"
    OrderEvent.objects.create(order=order, kind="payment", status="refunded", message=how, actor=actor)
    return order


# --- status -----------------------------------------------------------------


def _cancel(order, actor, reason):
    order.status = Order.Status.CANCELLED
    order.save(update_fields=["status", "updated_at"])
    for item in order.items.filter(stock_taken=True, product__isnull=False):
        Product.objects.filter(pk=item.product_id).update(stock_quantity=F("stock_quantity") + item.quantity)
    order.items.update(stock_taken=False)
    if order.coupon_id:
        Coupon.objects.filter(pk=order.coupon_id, used_count__gt=0).update(used_count=F("used_count") - 1)
    OrderEvent.objects.create(order=order, kind="status", status=order.status, message=reason, actor=actor)


@transaction.atomic
def change_status(order, status, actor, message=""):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if status not in workflow.next_statuses(order):
        if workflow.waiting_for_payment(order):
            raise Problem("This order is waiting for its online payment.", "unpaid")
        raise Problem(f"An order that is {order.get_status_display().lower()} cannot take that step.", "status")
    if status == Order.Status.CANCELLED:
        open_payment = order.payments.filter(status=Payment.Status.PENDING).exclude(session_id="").first()
        if open_payment:
            get_gateway().close(open_payment.session_id)
            Payment.objects.filter(pk=open_payment.pk).update(status=Payment.Status.FAILED)
            order.payment_status = Order.PaymentStatus.FAILED
            order.save(update_fields=["payment_status", "updated_at"])
        _cancel(order, actor, message)
    else:
        if status == Order.Status.COMPLETED:
            if order.payment_status != Order.PaymentStatus.PAID:
                raise Problem("Record the cash payment before completing this order.", "unpaid")
            order.completed_at = timezone.now()
        order.status = status
        order.save(update_fields=["status", "completed_at", "updated_at"])
        OrderEvent.objects.create(order=order, kind="status", status=status, message=message, actor=actor)
    transaction.on_commit(lambda: emails.status_changed(order))
    return order


def add_note(order, message, actor):
    message = message.strip()
    if not message:
        raise Problem("Write a note first.")
    return OrderEvent.objects.create(order=order, kind="note", message=message[:500], actor=actor)
