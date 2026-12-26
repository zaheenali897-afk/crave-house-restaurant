import io
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import User
from apps.catalog.models import Category, Product, ProductAddon, ProductAddonGroup, ProductVariation
from apps.core.models import DeliverySettings, RestaurantSettings
from apps.promotions.models import Coupon

PASSWORD = "Gr1ll-master-9"


def png(size=(900, 600), color=(180, 40, 20), name="photo.png"):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return SimpleUploadedFile(name, out.getvalue(), "image/png")


class ShopTestCase(APITestCase):
    def setUp(self):
        RestaurantSettings(currency_decimals=2, currency_symbol="$", currency_code="USD").save()
        DeliverySettings(delivery_fee=Decimal("3.00"), free_delivery_threshold=Decimal("50"), minimum_order_amount=Decimal("5")).save()
        self.burgers = Category.objects.create(name="Burgers", slug="burgers")
        self.fries_category = Category.objects.create(name="Fries", slug="fries")
        self.burger = Product.objects.create(category=self.burgers, name="House Burger", slug="house-burger", price=10)
        self.single = ProductVariation.objects.create(product=self.burger, name="Single", price=10, is_default=True)
        self.double = ProductVariation.objects.create(product=self.burger, name="Double", price=14, sale_price=12, sort_order=1)
        self.extras = ProductAddonGroup.objects.create(name="Extras", max_select=2)
        self.cheese = ProductAddon.objects.create(group=self.extras, name="Cheese", price=Decimal("1.50"))
        self.bacon = ProductAddon.objects.create(group=self.extras, name="Beef bacon", price=2)
        self.egg = ProductAddon.objects.create(group=self.extras, name="Egg", price=1)
        self.burger.addon_groups.add(self.extras)
        self.fries = Product.objects.create(category=self.fries_category, name="Salted Fries", slug="salted-fries", price=4)

    def make_user(self, email="sam@example.test", role="customer", name="Sam Customer"):
        return User.objects.create_user(email, PASSWORD, name=name, role=role)

    def client_for(self, role):
        client = APIClient()
        client.force_login(self.make_user(f"{role}@example.test", role, role.title()))
        return client

    def add(self, product, client=None, **extra):
        return (client or self.client).post("/api/cart/items/", {"product_id": product.pk, **extra})

    def coupon(self, **extra):
        return Coupon.objects.create(**{"code": "TEN", "value": 10, **extra})

    def details(self, total, **extra):
        return {
            "name": "Sam", "email": "sam@example.test", "phone": "+92 300 1234567", "fulfilment": "delivery",
            "address": "1 Test Street", "city": "Lahore", "payment_method": "cash", "expected_total": str(total), **extra,
        }

    def order(self, client=None, **extra):
        client = client or self.client
        self.add(self.fries, client, quantity=2)
        with self.captureOnCommitCallbacks(execute=True):
            response = client.post("/api/orders/checkout/", self.details("11.00", **extra))
        self.assertEqual(response.status_code, 201, response.data)
        return response.data
