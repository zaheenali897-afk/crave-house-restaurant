"""The starter menu must be complete, load once, and never invent activity."""
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase

from apps.catalog.models import Product
from apps.orders.models import Order
from apps.reviews.models import Review


class StarterContentTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("load_starter", stdout=StringIO())

    def test_every_page_has_what_it_needs(self):
        self.assertEqual(Product.objects.count(), 28)
        self.assertFalse(Product.objects.filter(image=None).exists())
        for product in Product.objects.all():
            data = self.client.get(f"/api/catalog/products/{product.slug}/").json()
            self.assertTrue(data["product"]["image"], product.slug)
            self.assertNotIn(product.slug, [p["slug"] for p in data["related"]])

    def test_from_price_only_when_sizes_differ(self):
        rows = {p["slug"]: p for p in self.client.get("/api/catalog/products/?page_size=48").json()["results"]}
        self.assertTrue(rows["house-stack"]["has_range"])
        self.assertFalse(rows["the-original"]["has_range"])

    def test_no_invented_activity(self):
        self.assertEqual((Order.objects.count(), Review.objects.count(), get_user_model().objects.count()), (0, 0, 0))

    def test_refuses_to_overwrite(self):
        with self.assertRaises(CommandError):
            call_command("load_starter", stdout=StringIO(), stderr=StringIO())
        self.assertEqual(Product.objects.count(), 28)

    def test_a_repeated_build_changes_nothing(self):
        Product.objects.filter(slug="house-stack").update(name="Renamed by the owner")
        out = StringIO()
        call_command("load_starter", "--if-empty", stdout=out)
        self.assertIn("Nothing was changed", out.getvalue())
        self.assertEqual(Product.objects.count(), 28)
        self.assertEqual(Product.objects.get(slug="house-stack").name, "Renamed by the owner")
