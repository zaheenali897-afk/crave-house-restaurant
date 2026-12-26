from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

from apps.catalog.models import Category, Product, picture
from apps.core.models import TimeStamped


class Coupon(TimeStamped):
    class Kind(models.TextChoices):
        PERCENT = "percent", "Percentage"
        FIXED = "fixed", "Fixed amount"

    code = models.CharField(max_length=30, unique=True)
    description = models.CharField(max_length=160, blank=True)
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.PERCENT)
    value = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    minimum_order = models.DecimalField(max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    starts_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    usage_limit = models.PositiveIntegerField(null=True, blank=True)
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    # Both empty: the whole basket. Otherwise only matching lines are discounted.
    products = models.ManyToManyField(Product, blank=True, related_name="coupons")
    categories = models.ManyToManyField(Category, blank=True, related_name="coupons")

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.code

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def why_unusable(self):
        now = timezone.now()
        if not self.is_active:
            return "This code is not active."
        if self.starts_at and now < self.starts_at:
            return "This code is not valid yet."
        if self.expires_at and now >= self.expires_at:
            return "This code has expired."
        if self.usage_limit is not None and self.used_count >= self.usage_limit:
            return "This code has been fully used."
        return ""


class ScheduledQuerySet(models.QuerySet):
    def live(self):
        now = timezone.now()
        return self.filter(
            models.Q(starts_at__isnull=True) | models.Q(starts_at__lte=now),
            models.Q(ends_at__isnull=True) | models.Q(ends_at__gt=now),
            is_active=True,
        )


class Scheduled(TimeStamped):
    is_active = models.BooleanField(default=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    sort_order = models.PositiveIntegerField(default=0)

    objects = ScheduledQuerySet.as_manager()

    class Meta:
        abstract = True
        ordering = ["sort_order", "id"]


class Promotion(Scheduled):
    """An offer shown in the homepage's offers section, optionally tied to a coupon."""

    title = models.CharField(max_length=80)
    text = models.CharField(max_length=240, blank=True)
    image = picture()
    coupon = models.ForeignKey(Coupon, null=True, blank=True, on_delete=models.SET_NULL, related_name="promotions")
    button_label = models.CharField(max_length=30, blank=True)
    link = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return self.title


class Banner(Scheduled):
    class Placement(models.TextChoices):
        ANNOUNCEMENT = "announcement", "Strip above the navigation"
        HOME = "home", "Homepage, wide picture"
        MENU = "menu", "Top of the menu page"

    placement = models.CharField(max_length=14, choices=Placement.choices, db_index=True)
    title = models.CharField(max_length=100)
    text = models.CharField(max_length=200, blank=True)
    image = picture()
    button_label = models.CharField(max_length=30, blank=True)
    link = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return self.title
