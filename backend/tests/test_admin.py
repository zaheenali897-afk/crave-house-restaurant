import json

from django.core.files.uploadedfile import SimpleUploadedFile

from apps.catalog.models import Product
from apps.content.models import HomepageSection
from apps.core.models import MediaAsset, SiteSettings
from apps.orders.models import Order
from apps.reviews.models import Review

from .base import ShopTestCase, png

MANAGER_ONLY = ["dashboard", "products", "categories", "addon-groups", "customers", "reviews", "coupons", "promotions",
                "banners", "subscribers", "sections", "nav-links", "media", "section-types"]
OWNER_ONLY = ["team", "settings/site", "settings/restaurant", "settings/delivery"]


class AccessTests(ShopTestCase):
    def test_every_endpoint_by_role(self):
        clients = {role: self.client_for(role) for role in ("customer", "kitchen", "manager", "owner")}
        for path in [*MANAGER_ONLY, *OWNER_ONLY, "orders", "queue"]:
            url = f"/api/admin/{path}/"
            self.assertEqual(self.client.get(url).status_code, 401, path)
            self.assertEqual(clients["customer"].get(url).status_code, 403, path)
            self.assertEqual(clients["owner"].get(url).status_code, 200, path)
            self.assertEqual(clients["manager"].get(url).status_code, 403 if path in OWNER_ONLY else 200, path)
            self.assertEqual(clients["kitchen"].get(url).status_code, 200 if path in ("orders", "queue") else 403, path)

    def test_team_roles(self):
        owner = self.client_for("owner")
        person = self.make_user()
        self.assertEqual(owner.post("/api/admin/team/", {"email": person.email, "role": "manager"}).status_code, 201)
        person.refresh_from_db()
        self.assertEqual(person.role, "manager")
        me = next(p for p in owner.get("/api/admin/team/").data if p["email"] == "owner@example.test")
        self.assertEqual(owner.patch(f"/api/admin/team/{me['id']}/", {"role": "customer"}).status_code, 400)


class ProductAdminTests(ShopTestCase):
    def setUp(self):
        super().setUp()
        self.staff = self.client_for("manager")

    def upload(self, **extra):
        return self.staff.post("/api/admin/media/", {"file": png(**extra)}, format="multipart")

    def test_create_edit_and_delete(self):
        a, b = self.upload().data["id"], self.upload(size=(2000, 1000)).data["id"]
        form = {
            "name": "Hot Honey Chicken", "category": self.burgers.pk, "price": "9.50", "sku": "HHC", "image": a,
            "gallery": [b, a], "addon_groups": [self.extras.pk], "label": "New",
            "variations": [{"name": "Regular", "price": "9.50", "is_default": True}, {"name": "Large", "price": "12", "sale_price": "11"}],
        }
        made = self.staff.post("/api/admin/products/", form)
        self.assertEqual(made.status_code, 201, made.data)
        self.assertEqual([g["id"] for g in made.data["gallery"]], [b, a])
        public = self.client.get("/api/catalog/products/hot-honey-chicken/").data["product"]
        self.assertEqual([v["current_price"] for v in public["variations"]], ["9.50", "11.00"])
        self.assertEqual(len(public["image"]["sources"]), 2)

        sizes = made.data["variations"]
        sizes[0]["name"], sizes[1]["name"] = "Large", "Regular"  # swapped names must not collide
        for s in sizes:
            s["image"] = None
        url = f"/api/admin/products/{made.data['id']}/"
        edited = self.staff.patch(url, {"variations": sizes[::-1], "gallery": [a], "is_published": False})
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertEqual([v["name"] for v in edited.data["variations"]], ["Regular", "Large"])
        self.assertEqual(self.client.get("/api/catalog/products/hot-honey-chicken/").status_code, 404)
        self.assertEqual(self.staff.delete(url).status_code, 204)

    def test_validation(self):
        base = {"name": "X", "category": self.burgers.pk, "price": "5"}
        self.assertIn("sale_price", self.staff.post("/api/admin/products/", {**base, "sale_price": "6"}).data["errors"])
        self.assertIn("price", self.staff.post("/api/admin/products/", {**base, "price": "-1"}).data["errors"])
        self.assertIn("name", self.staff.post("/api/admin/products/", {**base, "name": ""}).data["errors"])
        stolen = {**base, "variations": [{"id": self.single.pk, "name": "Mine", "price": "1"}]}
        self.assertEqual(self.staff.post("/api/admin/products/", stolen).status_code, 400)

    def test_flag_duplicate_and_reorder(self):
        url = f"/api/admin/products/{self.burger.pk}/"
        self.staff.post(f"{url}flag/", {"name": "is_featured", "value": True})
        self.burger.refresh_from_db()
        self.assertTrue(self.burger.is_featured)
        self.assertEqual(self.staff.post(f"{url}flag/", {"name": "price", "value": True}).status_code, 400)
        copy = Product.objects.get(pk=self.staff.post(f"{url}duplicate/").data["id"])
        self.assertEqual((copy.variations.count(), copy.is_published, copy.slug), (2, False, "house-burger-copy"))
        self.staff.post("/api/admin/categories/reorder/", {"ids": [self.fries_category.pk, self.burgers.pk]})
        self.assertEqual(self.client.get("/api/catalog/categories/").data[0]["slug"], "fries")

    def test_category_in_use_cannot_be_deleted(self):
        self.assertEqual(self.staff.delete(f"/api/admin/categories/{self.burgers.pk}/").status_code, 409)

    def test_addon_groups(self):
        form = {"name": "Dips", "max_select": 2, "addons": [{"name": "Garlic", "price": "1"}, {"name": "Smoke", "price": "1"}]}
        made = self.staff.post("/api/admin/addon-groups/", form).data
        made["addons"].pop()
        made["addons"][0]["price"] = "2.00"
        saved = self.staff.patch(f"/api/admin/addon-groups/{made['id']}/", {"addons": made["addons"]}).data
        self.assertEqual([(a["name"], a["price"]) for a in saved["addons"]], [("Garlic", "2.00")])
        self.assertEqual(self.staff.post("/api/admin/addon-groups/", {**form, "min_select": 3}).status_code, 400)

    def test_uploads_are_checked(self):
        fake = SimpleUploadedFile("x.png", b"<?php echo 1;", "image/png")
        self.assertEqual(self.staff.post("/api/admin/media/", {"file": fake}, format="multipart").status_code, 400)
        svg = SimpleUploadedFile("x.svg", b"<svg onload='alert(1)'/>", "image/svg+xml")
        self.assertEqual(self.staff.post("/api/admin/media/", {"file": svg}, format="multipart").status_code, 400)
        data = self.upload().data
        self.assertTrue(data["src"].endswith(".webp"))
        self.assertEqual(self.client.get(data["src"]).status_code, 200)
        self.assertEqual(self.client.get("/media/../config/settings/base.py").status_code, 400)

    def test_without_bucket_keys_pictures_are_left_alone(self):
        pk = self.upload().data["id"]
        with self.settings(MEDIA_READ_ONLY=True):
            for reply in (self.upload(), self.staff.delete(f"/api/admin/media/{pk}/")):
                self.assertEqual((reply.status_code, reply.data["code"]), (400, "storage_read_only"), reply.data)
        self.assertTrue(MediaAsset.objects.filter(pk=pk).exists())

    def test_pictures_in_use_are_kept(self):
        pk = self.upload().data["id"]
        self.staff.patch(f"/api/admin/products/{self.burger.pk}/", {"image": pk})
        self.assertEqual(self.staff.delete(f"/api/admin/media/{pk}/").status_code, 409)
        other = self.upload().data["id"]
        made = self.staff.post("/api/admin/sections/", {"kind": "story", "content": {"title": "Us", "image": other}})
        self.assertEqual(made.status_code, 201, made.data)
        self.assertEqual(self.staff.delete(f"/api/admin/media/{other}/").status_code, 409)
        self.staff.delete(f"/api/admin/sections/{made.data['id']}/")
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.staff.delete(f"/api/admin/media/{other}/").status_code, 204)
        self.assertFalse(MediaAsset.objects.filter(pk=other).exists())


class ContentAdminTests(ShopTestCase):
    def test_the_film_switch_is_on_until_someone_turns_it_off(self):
        staff = self.client_for("manager")
        hero = {"kind": "hero", "content": {"headline": "Hello"}}
        made = staff.post("/api/admin/sections/", hero)
        self.assertEqual(made.status_code, 201, made.data)
        self.assertIs(made.data["content"]["film"], True)
        url = f"/api/admin/sections/{made.data['id']}/"
        self.assertIs(staff.patch(url, {"content": {"headline": "Hello", "film": False}}).data["content"]["film"], False)
        self.assertEqual(staff.patch(url, {"content": {"headline": "Hello", "film": "maybe"}}).status_code, 400)

    def test_sections_change_the_homepage(self):
        staff = self.client_for("manager")
        a = staff.post("/api/admin/sections/", {"kind": "delivery", "content": {"title": "How it works", "steps": [{"title": "Pick"}]}}).data
        b = staff.post("/api/admin/sections/", {"kind": "featured", "content": {"title": "Chosen"}}).data

        def home():
            return [s["content"]["title"] for s in self.client.get("/api/content/home/").data["sections"]]

        self.assertEqual(home(), ["How it works"])  # nothing is featured yet
        Product.objects.filter(pk=self.burger.pk).update(is_featured=True)
        self.assertEqual(home(), ["How it works", "Chosen"])
        staff.post("/api/admin/sections/reorder/", {"ids": [b["id"], a["id"]]})
        self.assertEqual(home(), ["Chosen", "How it works"])
        staff.patch(f"/api/admin/sections/{a['id']}/", {"is_visible": False})
        staff.patch(f"/api/admin/sections/{b['id']}/", {"content": {"title": "New words"}})
        self.assertEqual(home(), ["New words"])

    def test_section_rules(self):
        staff = self.client_for("manager")
        bad_link = {"kind": "hero", "content": {"headline": "Hi", "primary_link": "javascript:alert(1)"}}
        self.assertIn("content.primary_link", staff.post("/api/admin/sections/", bad_link).data["errors"])
        self.assertEqual(staff.post("/api/admin/sections/", {"kind": "nope", "content": {}}).status_code, 400)
        staff.post("/api/admin/sections/", {"kind": "hero", "content": {"headline": "Hi"}})
        self.assertEqual(staff.post("/api/admin/sections/", {"kind": "hero", "content": {"headline": "Hi"}}).status_code, 400)
        self.assertEqual(HomepageSection.objects.count(), 1)

    def test_links_banners_offers_and_newsletter(self):
        staff = self.client_for("manager")
        self.assertEqual(staff.post("/api/admin/nav-links/", {"label": "Bad", "url": "javascript:1"}).status_code, 400)
        staff.post("/api/admin/nav-links/", {"label": "Menu", "url": "/menu", "location": "header"})
        staff.post("/api/admin/banners/", {"placement": "announcement", "title": "Late kitchen on Fridays"})
        site = self.client.get("/api/site/").data
        self.assertEqual((site["links"]["header"][0]["label"], site["announcement"]["title"]), ("Menu", "Late kitchen on Fridays"))
        self.client.post("/api/content/newsletter/", {"email": "a@example.test"})
        self.client.post("/api/content/newsletter/", {"email": "a@example.test"})
        self.assertIn(b"a@example.test", staff.get("/api/admin/subscribers/export/").content)
        self.assertEqual(staff.get("/api/admin/subscribers/").data["count"], 1)

    def test_settings_reach_the_site(self):
        owner = self.client_for("owner")
        self.assertEqual(owner.patch("/api/admin/settings/site/", {"site_name": "Crave Two"}).status_code, 200)
        self.assertEqual(self.client.get("/api/site/").data["site"]["site_name"], "Crave Two")
        self.assertEqual(SiteSettings.objects.count(), 1)
        owner.patch("/api/admin/settings/restaurant/", {"currency_code": "gbp", "currency_symbol": "£"})
        self.assertEqual(self.client.get("/api/site/").data["restaurant"]["currency_code"], "GBP")
        self.assertEqual(owner.patch("/api/admin/settings/restaurant/", {"timezone": "Mars/Base"}).status_code, 400)
        self.assertEqual(owner.patch("/api/admin/settings/delivery/", {"delivery_enabled": False, "pickup_enabled": False}).status_code, 400)
        owner.patch("/api/admin/settings/delivery/", {"delivery_fee": "7.25"})
        self.assertEqual(self.add(self.fries).data["delivery_fee"], "7.25")


class OrderAdminTests(ShopTestCase):
    def test_full_workflow(self):
        self.order()
        order, staff = Order.objects.get(), self.client_for("manager")
        url = f"/api/admin/orders/{order.pk}/"
        self.assertEqual(staff.post(f"{url}status/", {"status": "completed"}).status_code, 400)
        for step in ("confirmed", "preparing", "ready", "out_for_delivery"):
            self.assertEqual(staff.post(f"{url}status/", {"status": step}).data["status"], step)
        self.assertEqual(staff.post(f"{url}status/", {"status": "completed"}).data["code"], "unpaid")
        self.assertEqual(staff.post(f"{url}record-cash/").data["payment_status"], "paid")
        self.assertEqual(staff.post(f"{url}status/", {"status": "completed"}).data["next_statuses"], [])
        self.assertEqual(staff.post(f"{url}status/", {"status": "cancelled"}).status_code, 400)
        noted = staff.post(f"{url}note/", {"message": "Left with the guard"}).data
        self.assertEqual(noted["events"][0]["message"], "Left with the guard")
        self.assertNotIn("Left with the guard", json.dumps(self.client.get(f"/api/orders/{order.token}/").data, default=str))
        self.assertEqual(staff.patch(url, {"payment_status": "refunded"}).status_code, 405)
        self.assertEqual(staff.get("/api/admin/orders/?q=sam&status=completed").data["count"], 1)
        self.assertEqual(staff.get("/api/admin/orders/?status=active").data["count"], 0)

    def test_dashboard_counts_only_real_money(self):
        staff = self.client_for("manager")
        self.assertEqual(staff.get("/api/admin/dashboard/").data["totals"]["revenue"], "0.00")
        self.order()
        self.order()
        first = Order.objects.first()
        staff.post(f"/api/admin/orders/{first.pk}/record-cash/")
        data = staff.get("/api/admin/dashboard/?days=7").data
        self.assertEqual((data["totals"]["orders"], data["totals"]["pending"], data["totals"]["revenue"]), (2, 2, "11.00"))
        self.assertEqual(data["best_sellers"][0]["sold"], 4)
        self.assertEqual((len(data["series"]), data["series"][-1]["orders"]), (7, 2))

    def test_customers(self):
        person, staff = self.make_user(), self.client_for("manager")
        self.client.force_login(person)
        self.order()
        row = staff.get("/api/admin/customers/?q=sam").data["results"][0]
        self.assertEqual(row["order_count"], 1)
        detail = staff.get(f"/api/admin/customers/{person.pk}/").data
        self.assertNotIn("password", json.dumps(detail, default=str))
        staff.patch(f"/api/admin/customers/{person.pk}/", {"is_active": False})
        self.assertEqual(self.client.get("/api/orders/mine/").status_code, 401)

    def test_reviews(self):
        staff = self.client_for("manager")
        made = staff.post("/api/admin/reviews/", {"name": "Bilal", "rating": 4, "body": "Good.", "status": "approved", "is_featured": True, "product": self.fries.pk}).data
        self.assertFalse(made["is_verified"])
        HomepageSection.objects.create(kind="reviews", content={"title": "Said"})
        self.assertEqual(self.client.get("/api/content/home/").data["sections"][0]["records"][0]["name"], "Bilal")
        staff.patch(f"/api/admin/reviews/{made['id']}/", {"status": "rejected"})
        self.assertEqual(self.client.get("/api/content/home/").data["sections"], [])
        staff.delete(f"/api/admin/reviews/{made['id']}/")
        self.assertFalse(Review.objects.exists())
