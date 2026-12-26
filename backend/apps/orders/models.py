import uuid

from django.conf import settings
from django.db import models

from apps.catalog.models import Product, ProductVariation, picture
from apps.core.models import TimeStamped
from apps.promotions.models import Coupon

MONEY = {"max_digits": 10, "decimal_places": 2}


class Order(TimeStamped):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        PREPARING = "preparing", "Preparing"
        READY = "ready", "Ready"
        OUT_FOR_DELIVERY = "out_for_delivery", "Out for Delivery"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    class Fulfilment(models.TextChoices):
        DELIVERY = "delivery", "Delivery"
        PICKUP = "pickup", "Pickup"

    class Method(models.TextChoices):
        CASH = "cash", "Cash"
        ONLINE = "online", "Card, paid online"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    number = models.CharField(max_length=16, unique=True)
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)  # lets guests open their order
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="orders")
    status = models.CharField(max_length=18, choices=Status.choices, default=Status.PENDING, db_index=True)
    fulfilment = models.CharField(max_length=10, choices=Fulfilment.choices)

    customer_name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=40)
    address = models.CharField(max_length=240, blank=True)
    city = models.CharField(max_length=80, blank=True)
    delivery_instructions = models.CharField(max_length=240, blank=True)
    notes = models.CharField(max_length=500, blank=True)

    subtotal = models.DecimalField(**MONEY)
    discount = models.DecimalField(default=0, **MONEY)
    coupon = models.ForeignKey(Coupon, null=True, blank=True, on_delete=models.SET_NULL, related_name="orders")
    coupon_code = models.CharField(max_length=30, blank=True)
    delivery_fee = models.DecimalField(default=0, **MONEY)
    tax = models.DecimalField(default=0, **MONEY)
    tax_label = models.CharField(max_length=30, blank=True)
    tax_inclusive = models.BooleanField(default=False)
    total = models.DecimalField(**MONEY)
    currency_code = models.CharField(max_length=3)
    currency_symbol = models.CharField(max_length=6)
    currency_decimals = models.PositiveSmallIntegerField(default=2)

    payment_method = models.CharField(max_length=10, choices=Method.choices)
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID, db_index=True)
    estimated_minutes = models.PositiveSmallIntegerField(default=0)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-id"]
        indexes = [models.Index(fields=["created_at"])]

    def __str__(self):
        return self.number


class OrderItem(models.Model):
    """A copy of what was bought, so later menu edits never rewrite history."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.SET_NULL, related_name="order_items")
    variation = models.ForeignKey(ProductVariation, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    product_name = models.CharField(max_length=120)
    variation_name = models.CharField(max_length=60, blank=True)
    sku = models.CharField(max_length=40, blank=True)
    addons = models.JSONField(default=list)  # [{"group", "name", "price"}]
    image = picture()
    unit_price = models.DecimalField(**MONEY)
    quantity = models.PositiveSmallIntegerField()
    line_total = models.DecimalField(**MONEY)
    stock_taken = models.BooleanField(default=False)

    class Meta:
        ordering = ["id"]


class OrderEvent(models.Model):
    class Kind(models.TextChoices):
        STATUS = "status", "Status"
        PAYMENT = "payment", "Payment"
        NOTE = "note", "Internal note"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=8, choices=Kind.choices)
    status = models.CharField(max_length=18, blank=True)
    message = models.CharField(max_length=500, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]


class Payment(TimeStamped):
    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for the gateway"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="payments")
    provider = models.CharField(max_length=20)  # "cash" or a gateway name
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    amount = models.DecimalField(**MONEY)
    currency_code = models.CharField(max_length=3)
    session_id = models.CharField(max_length=200, blank=True, db_index=True)
    transaction_id = models.CharField(max_length=200, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-id"]
