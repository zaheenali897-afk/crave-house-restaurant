from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.models import DeliverySettings, RestaurantSettings, SiteSettings
from apps.orders.models import Order

from .base import PASSWORD, ShopTestCase


class CatalogTests(ShopTestCase):
    def test_list_search_filter_sort(self):
        def names(query):
            return [p["name"] for p in self.client.get(f"/api/catalog/products/?{query}").data["results"]]

        self.assertEqual(names("q=house"), ["House Burger"])
        self.assertEqual(names("category=fries"), ["Salted Fries"])
        self.assertEqual(names("sort=price"), ["Salted Fries", "House Burger"])
        self.assertEqual(names("sort=-price"), ["House Burger", "Salted Fries"])
        self.assertEqual(names("sale=1"), ["House Burger"])
        self.assertEqual(names("max_price=5"), ["Salted Fries"])

    def test_hidden_products_stay_hidden(self):
        self.burger.is_published = False
        self.burger.save()
        self.assertEqual(self.client.get("/api/catalog/products/house-burger/").status_code, 404)
        self.assertEqual(self.client.get("/api/catalog/products/").data["count"], 1)
        self.assertEqual(self.add(self.burger, variation_id=self.single.pk).status_code, 400)

    def test_detail_has_sizes_and_extras(self):
        data = self.client.get("/api/catalog/products/house-burger/").data["product"]
        self.assertEqual([v["current_price"] for v in data["variations"]], ["10.00", "12.00"])
        self.assertEqual(len(data["addon_groups"][0]["addons"]), 3)


class CartTests(ShopTestCase):
    def test_size_sale_price_extras_and_quantity(self):
        data = self.add(self.burger, variation_id=self.double.pk, addon_ids=[self.cheese.pk, self.bacon.pk], quantity=2).data
        self.assertEqual(data["lines"][0]["unit_price"], "15.50")
        self.assertEqual(data["subtotal"], "31.00")
        self.assertEqual(data["delivery_fee"], "3.00")
        self.assertEqual(data["total"], "34.00")
        self.assertEqual(data["free_delivery_gap"], "19.00")

    def test_client_prices_are_ignored(self):
        data = self.client.post("/api/cart/items/", {"product_id": self.fries.pk, "price": "0.01", "unit_price": "0.01"}).data
        self.assertEqual(data["subtotal"], "4.00")

    def test_same_choice_merges_and_different_does_not(self):
        self.add(self.burger, variation_id=self.single.pk)
        self.add(self.burger, variation_id=self.single.pk)
        data = self.add(self.burger, variation_id=self.single.pk, addon_ids=[self.egg.pk]).data
        self.assertEqual([line["quantity"] for line in data["lines"]], [2, 1])

    def test_bad_choices_are_refused(self):
        other = [
            {},  # no size
            {"variation_id": 99999},
            {"variation_id": self.single.pk, "addon_ids": [99999]},
            {"variation_id": self.single.pk, "addon_ids": [self.cheese.pk, self.bacon.pk, self.egg.pk]},
            {"variation_id": self.single.pk, "quantity": 0},
            {"variation_id": self.single.pk, "quantity": -3},
            {"variation_id": self.single.pk, "quantity": "lots"},
            {"variation_id": self.single.pk, "addon_ids": "x"},
        ]
        for extra in other:
            self.assertEqual(self.add(self.burger, **extra).status_code, 400, extra)

    def test_change_size_updates_price_and_merges(self):
        self.add(self.burger, variation_id=self.double.pk)
        line = self.add(self.burger, variation_id=self.single.pk).data["lines"][1]
        data = self.client.patch(f"/api/cart/items/{line['id']}/", {"variation_id": self.double.pk}).data
        self.assertEqual(len(data["lines"]), 1)
        self.assertEqual(data["subtotal"], "24.00")

    def test_other_peoples_lines_are_out_of_reach(self):
        line = self.add(self.fries).data["lines"][0]
        self.assertEqual(APIClient().delete(f"/api/cart/items/{line['id']}/").status_code, 404)

    def test_free_delivery_pickup_and_tax(self):
        self.assertEqual(self.add(self.fries, quantity=13).data["delivery_fee"], "0")
        RestaurantSettings.objects.update(tax_enabled=True, tax_rate=10)
        self.assertEqual(self.client.get("/api/cart/?fulfilment=pickup").data["total"], "57.20")
        RestaurantSettings.objects.update(tax_inclusive=True)
        data = self.client.get("/api/cart/?fulfilment=pickup").data
        self.assertEqual((data["total"], data["tax"]), ("52.00", "4.73"))

    def test_guest_basket_joins_account(self):
        user = self.make_user()
        self.add(self.fries)
        self.client.post("/api/auth/login/", {"email": user.email, "password": PASSWORD})
        self.assertEqual(self.client.get("/api/cart/").data["count"], 1)
        again = APIClient()
        self.add(self.fries, again, quantity=2)
        again.post("/api/auth/login/", {"email": user.email, "password": PASSWORD})
        self.assertEqual(again.get("/api/cart/").data["count"], 3)


class CouponTests(ShopTestCase):
    def apply(self, code="ten"):
        return self.client.post("/api/cart/coupon/", {"code": code})

    def test_percent_fixed_and_eligible_lines(self):
        self.add(self.burger, variation_id=self.single.pk)
        self.add(self.fries)
        coupon = self.coupon()
        self.assertEqual(self.apply().data["discount"], "1.40")
        coupon.categories.add(self.fries_category)
        self.assertEqual(self.client.get("/api/cart/").data["discount"], "0.40")
        coupon.kind, coupon.value = "fixed", 50
        coupon.save()
        self.assertEqual(self.client.get("/api/cart/").data["discount"], "4.00")

    def test_refusals(self):
        self.add(self.fries)
        now = timezone.now()
        cases = {
            "OFF": {"is_active": False}, "OLD": {"expires_at": now - timedelta(days=1)},
            "SOON": {"starts_at": now + timedelta(days=1)}, "USED": {"usage_limit": 1, "used_count": 1},
            "BIG": {"minimum_order": 100},
        }
        for code, extra in cases.items():
            self.coupon(code=code, **extra)
            self.assertEqual(self.apply(code).status_code, 400, code)
        self.assertEqual(self.apply("NOPE").status_code, 400)

    def test_usage_is_counted_and_returned_on_cancel(self):
        coupon = self.coupon(usage_limit=1)
        self.add(self.fries, quantity=2)
        self.apply()
        response = self.client.post("/api/orders/checkout/", self.details("10.20"))
        self.assertEqual(response.status_code, 201, response.data)
        coupon.refresh_from_db()
        self.assertEqual(coupon.used_count, 1)
        order = Order.objects.get()
        self.client_for("manager").post(f"/api/admin/orders/{order.pk}/status/", {"status": "cancelled"})
        coupon.refresh_from_db()
        self.assertEqual(coupon.used_count, 0)


class CheckoutTests(ShopTestCase):
    def test_guest_cash_order(self):
        data = self.order()
        order = Order.objects.get(number=data["number"])
        self.assertEqual((order.total, order.payment_status, order.status), (Decimal("11.00"), "unpaid", "pending"))
        self.assertEqual(self.client.get("/api/cart/").data["count"], 0)
        self.assertIn(order.number, mail.outbox[0].subject)
        seen = APIClient().get(f"/api/orders/{data['token']}/").data
        self.assertEqual(seen["items"][0]["quantity"], 2)
        self.assertNotIn("events", seen)

    def test_changed_price_stops_the_order(self):
        self.add(self.fries, quantity=2)
        self.fries.price = 6
        self.fries.save()
        response = self.client.post("/api/orders/checkout/", self.details("11.00"))
        self.assertEqual((response.status_code, response.data["code"]), (409, "price_changed"))
        self.assertFalse(Order.objects.exists())

    def test_form_errors(self):
        self.add(self.fries, quantity=2)
        response = self.client.post("/api/orders/checkout/", self.details("11.00", address="", email="nope", phone="abc"))
        self.assertEqual(response.status_code, 400)
        self.assertLessEqual({"email", "phone"}, set(response.data["errors"]))
        response = self.client.post("/api/orders/checkout/", self.details("11.00", address=""))
        self.assertIn("address", response.data["errors"])

    def test_rules_from_settings(self):
        def refused(**extra):
            return self.client.post("/api/orders/checkout/", self.details("7.00", **extra)).data["code"]

        self.assertEqual(refused(), "empty")
        self.add(self.fries)
        self.assertEqual(refused(), "minimum")
        self.assertEqual(refused(payment_method="online"), "invalid")
        DeliverySettings.objects.update(cities=["Karachi"], minimum_order_amount=0)
        self.assertIn("city", self.client.post("/api/orders/checkout/", self.details("7.00")).data["errors"])
        DeliverySettings.objects.update(cities=[], pickup_enabled=False)
        self.assertEqual(refused(fulfilment="pickup"), "invalid")
        RestaurantSettings.objects.update(accept_orders=False)
        self.assertEqual(refused(), "closed")

    def test_stock_is_taken_checked_and_returned(self):
        self.fries.track_stock, self.fries.stock_quantity = True, 3
        self.fries.save()
        self.order()
        self.fries.refresh_from_db()
        self.assertEqual(self.fries.stock_quantity, 1)
        self.assertEqual(self.add(self.fries, quantity=2).data["lines"][0]["issue"], "Only 1 Salted Fries left.")
        self.assertEqual(self.client.post("/api/orders/checkout/", self.details("11.00")).status_code, 409)
        self.client_for("kitchen").post(f"/api/admin/orders/{Order.objects.get().pk}/status/", {"status": "cancelled"})
        self.fries.refresh_from_db()
        self.assertEqual(self.fries.stock_quantity, 3)

    def test_history_keeps_old_names_and_prices(self):
        token = self.order()["token"]
        self.fries.delete()
        self.assertEqual(self.client.get(f"/api/orders/{token}/").data["items"][0]["product_name"], "Salted Fries")


class AccountTests(ShopTestCase):
    def test_signup_login_logout(self):
        form = {"name": "Ann", "email": "Ann@Example.test", "password": PASSWORD, "phone": ""}
        self.assertEqual(self.client.post("/api/auth/signup/", form).data["user"]["email"], "ann@example.test")
        self.assertIn("email", self.client.post("/api/auth/signup/", form).data["errors"])
        self.client.post("/api/auth/logout/")
        self.assertIsNone(self.client.get("/api/session/").data["user"])
        self.assertEqual(self.client.post("/api/auth/login/", {"email": "ann@example.test", "password": "x"}).status_code, 400)
        self.assertEqual(self.client.post("/api/auth/login/", {"email": "ANN@example.test", "password": PASSWORD}).status_code, 200)
        self.assertEqual(User.objects.get().role, "customer")

    def test_signup_cannot_choose_a_role_or_weak_password(self):
        form = {"name": "Ann", "email": "ann@example.test", "password": "12345678", "role": "owner"}
        self.assertIn("password", self.client.post("/api/auth/signup/", form).data["errors"])
        self.client.post("/api/auth/signup/", {**form, "password": PASSWORD})
        self.assertEqual(User.objects.get().role, "customer")

    def test_password_reset_works_once(self):
        user = self.make_user()
        self.client.post("/api/auth/password-reset/", {"email": user.email})
        self.assertEqual(self.client.post("/api/auth/password-reset/", {"email": "nobody@example.test"}).status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        link = next(w for w in mail.outbox[0].body.split() if "/reset-password/" in w)
        uid, token = link.split("/")[-2:]
        form = {"uid": uid, "token": token, "password": "N3w-secret-word"}
        self.assertEqual(self.client.post("/api/auth/password-reset/confirm/", form).status_code, 200)
        self.assertEqual(self.client.post("/api/auth/password-reset/confirm/", form).data["code"], "bad_token")
        user.refresh_from_db()
        self.assertTrue(user.check_password("N3w-secret-word"))

    def test_profile_addresses_and_password_change(self):
        user = self.make_user()
        self.assertEqual(self.client.patch("/api/auth/profile/", {"name": "X"}).status_code, 401)
        self.client.force_login(user)
        self.assertEqual(self.client.patch("/api/auth/profile/", {"name": "New", "phone": "0300 1234567"}).data["phone"], "0300 1234567")
        a = self.client.post("/api/auth/addresses/", {"label": "Home", "line": "1 A St", "city": "Lahore"}).data
        b = self.client.post("/api/auth/addresses/", {"label": "Work", "line": "2 B St", "city": "Lahore", "is_default": True}).data
        rows = self.client.get("/api/auth/addresses/").data
        self.assertEqual([r["id"] for r in rows if r["is_default"]], [b["id"]])
        stranger = self.client_for("manager")
        self.assertEqual(stranger.delete(f"/api/auth/addresses/{a['id']}/").status_code, 404)
        self.assertEqual(self.client.post("/api/auth/password/", {"current_password": "x", "password": "N3w-secret-word"}).status_code, 400)
        self.assertEqual(self.client.post("/api/auth/password/", {"current_password": PASSWORD, "password": "N3w-secret-word"}).status_code, 200)
        self.assertIsNotNone(self.client.get("/api/session/").data["user"])

    def test_only_own_orders_are_listed(self):
        user = self.make_user()
        self.order()
        self.client.force_login(user)
        self.assertEqual(self.client.get("/api/orders/mine/").data["count"], 0)
        self.order()
        self.assertEqual(self.client.get("/api/orders/mine/").data["count"], 1)


class ReviewTests(ShopTestCase):
    def test_only_after_a_completed_order_and_only_shown_when_approved(self):
        user = self.make_user()
        self.client.force_login(user)
        form = {"product_id": self.fries.pk, "rating": 5, "body": "Crisp and salty all the way."}
        self.assertEqual(self.client.post("/api/reviews/mine/", form).data["code"], "not_bought")
        self.order()
        Order.objects.update(status="completed")
        self.assertEqual(self.client.get("/api/reviews/mine/").data["to_review"][0]["name"], "Salted Fries")
        self.assertEqual(self.client.post("/api/reviews/mine/", form).status_code, 201)
        self.assertEqual(self.client.post("/api/reviews/mine/", form).data["code"], "duplicate")
        page = "/api/catalog/products/salted-fries/"
        self.assertEqual(self.client.get(page).data["reviews"], [])
        user.reviews.update(status="approved")
        self.assertTrue(self.client.get(page).data["reviews"][0]["is_verified"])


class SiteTests(ShopTestCase):
    def test_csrf_is_enforced_for_guests(self):
        strict = APIClient(enforce_csrf_checks=True)
        self.assertEqual(self.add(self.fries, strict).status_code, 403)
        token = strict.get("/api/session/").data["csrf"]
        response = strict.post("/api/cart/items/", {"product_id": self.fries.pk}, headers={"X-CSRFToken": token})
        self.assertEqual(response.status_code, 201)

    def test_maintenance_mode_lets_only_the_team_in(self):
        SiteSettings(maintenance_mode=True).save()
        self.assertEqual(self.client.get("/api/catalog/products/").status_code, 503)
        self.assertTrue(self.client.get("/api/site/").data["site"]["maintenance_mode"])
        self.assertEqual(self.client_for("manager").get("/api/catalog/products/").status_code, 200)

    def test_opening_hours(self):
        from datetime import datetime
        from zoneinfo import ZoneInfo

        from apps.core.hours import default_opening_hours, is_open

        hours = {**default_opening_hours(), "fri": {"closed": False, "open": "18:00", "close": "02:00"}, "sat": {"closed": True}}
        zone = ZoneInfo("Asia/Karachi")
        self.assertTrue(is_open(hours, "Asia/Karachi", datetime(2026, 1, 3, 1, 0, tzinfo=zone)))  # Friday night
        self.assertFalse(is_open(hours, "Asia/Karachi", datetime(2026, 1, 3, 12, 0, tzinfo=zone)))  # Saturday

    def test_unknown_api_address_is_json_404(self):
        self.assertEqual(self.client.get("/api/nope/").data["message"], "There is nothing at this address.")
