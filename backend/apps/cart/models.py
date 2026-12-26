from django.conf import settings
from django.db import models

from apps.catalog.models import Product, ProductAddon, ProductVariation
from apps.core.models import TimeStamped
from apps.promotions.models import Coupon


class Cart(TimeStamped):
    """Belongs to an account, or to a browser session through session["cart_id"]."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="cart")
    coupon = models.ForeignKey(Coupon, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")


class CartItem(TimeStamped):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="+")
    variation = models.ForeignKey(ProductVariation, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    addons = models.ManyToManyField(ProductAddon, blank=True, related_name="+")
    quantity = models.PositiveSmallIntegerField(default=1)

    class Meta:
        ordering = ["id"]
