from django.db import models

from apps.core.models import TimeStamped


class HomepageSection(TimeStamped):
    """One block of the homepage. What it can hold is described in section_types.py."""

    kind = models.CharField(max_length=30)
    content = models.JSONField(default=dict, blank=True)
    is_visible = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]


class NavLink(models.Model):
    class Location(models.TextChoices):
        HEADER = "header", "Top navigation"
        FOOTER = "footer", "Footer"

    location = models.CharField(max_length=8, choices=Location.choices, default=Location.HEADER)
    label = models.CharField(max_length=40)
    url = models.CharField(max_length=200)
    is_visible = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["location", "sort_order", "id"]


class NewsletterSubscriber(models.Model):
    email = models.EmailField(unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
