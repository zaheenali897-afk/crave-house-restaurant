import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from .hours import default_opening_hours


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


def asset_path(instance, filename):
    return f"library/{uuid.uuid4().hex}.webp"


class MediaAsset(TimeStamped):
    """One uploaded picture. Everything on the site that shows a picture points here."""

    file = models.ImageField(upload_to=asset_path)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    # [{"w": 480, "path": "library/abc-480.webp"}, ...]
    variants = models.JSONField(default=list, blank=True)
    title = models.CharField(max_length=160, blank=True)
    alt = models.CharField(max_length=220, blank=True)
    credit = models.CharField(max_length=220, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.title or self.file.name


class ActivityLog(models.Model):
    """What the team did in the dashboard, newest first."""

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    message = models.CharField(max_length=240)
    link = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-id"]


class Singleton(models.Model):
    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]


class SiteSettings(Singleton):
    site_name = models.CharField(max_length=80, default="Crave House")
    tagline = models.CharField(max_length=160, blank=True)
    logo = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    footer_text = models.CharField(max_length=300, blank=True)
    footer_note = models.CharField(max_length=200, blank=True)
    instagram_url = models.URLField(blank=True)
    facebook_url = models.URLField(blank=True)
    tiktok_url = models.URLField(blank=True)
    youtube_url = models.URLField(blank=True)
    x_url = models.URLField(blank=True)

    seo_title = models.CharField(max_length=70, blank=True)
    seo_description = models.CharField(max_length=170, blank=True)
    menu_seo_title = models.CharField(max_length=70, blank=True)
    menu_seo_description = models.CharField(max_length=170, blank=True)
    share_image = models.ForeignKey(MediaAsset, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    allow_indexing = models.BooleanField(default=True)

    maintenance_mode = models.BooleanField(default=False)
    maintenance_message = models.CharField(
        max_length=300, blank=True, default="The kitchen is closed for a quick refit. We will be back shortly."
    )


class RestaurantSettings(Singleton):
    phone = models.CharField(max_length=40, blank=True)
    whatsapp = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=240, blank=True)
    city = models.CharField(max_length=80, blank=True)
    map_url = models.URLField(max_length=500, blank=True)
    order_email = models.EmailField(blank=True, help_text="New orders are emailed here.")

    timezone = models.CharField(max_length=60, default="Asia/Karachi")
    opening_hours = models.JSONField(default=default_opening_hours)
    accept_orders = models.BooleanField(default=True)
    enforce_opening_hours = models.BooleanField(default=False)

    currency_code = models.CharField(max_length=3, default="PKR")
    currency_symbol = models.CharField(max_length=6, default="Rs")
    currency_decimals = models.PositiveSmallIntegerField(default=0, validators=[MaxValueValidator(2)])

    tax_enabled = models.BooleanField(default=False)
    tax_label = models.CharField(max_length=30, default="Tax", blank=True)
    tax_rate = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, validators=[MinValueValidator(0), MaxValueValidator(100)]
    )
    tax_inclusive = models.BooleanField(default=False, help_text="Menu prices already include tax.")


class DeliverySettings(Singleton):
    delivery_enabled = models.BooleanField(default=True)
    pickup_enabled = models.BooleanField(default=True)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    free_delivery_threshold = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    minimum_order_amount = models.DecimalField(
        max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )
    delivery_minutes = models.PositiveSmallIntegerField(default=35, validators=[MaxValueValidator(600)])
    pickup_minutes = models.PositiveSmallIntegerField(default=20, validators=[MaxValueValidator(600)])
    area_note = models.CharField(max_length=240, blank=True)
    cities = models.JSONField(default=list, blank=True, help_text="Empty means any city.")

    cash_enabled = models.BooleanField(default=True)
    online_enabled = models.BooleanField(default=False)
