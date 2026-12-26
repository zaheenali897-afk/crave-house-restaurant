import hashlib
import hmac
import json
import time
from unittest import mock

from django.test import override_settings
from rest_framework.test import APIClient

from apps.core.models import DeliverySettings
from apps.orders.gateways import GatewayResult, StripeGateway
from apps.orders.models import Order

from .base import ShopTestCase

SECRET = "whsec_test"


@override_settings(STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET=SECRET)
class OnlinePaymentTests(ShopTestCase):
    """The gateway's network calls are replaced; signatures and all of our own checks are real."""

    def setUp(self):
        super().setUp()
        DeliverySettings.objects.update(online_enabled=True)
        patch = mock.patch.object(StripeGateway, "start", return_value=("cs_1", "https://pay.example/cs_1"))
        self.start = patch.start()
        self.addCleanup(patch.stop)

    def webhook(self, kind="checkout.session.completed", secret=SECRET, **extra):
        session = {"id": "cs_1", "payment_status": "paid", "status": "complete", "amount_total": 1100, "currency": "usd",
                   "payment_intent": "pi_1", **extra}
        body = json.dumps({"id": "evt_1", "object": "event", "type": kind, "data": {"object": {"object": "checkout.session", **session}}})
        stamp = int(time.time())
        signature = hmac.new(secret.encode(), f"{stamp}.{body}".encode(), hashlib.sha256).hexdigest()
        with self.captureOnCommitCallbacks(execute=True):
            return APIClient().post("/api/orders/webhooks/payment/", body, content_type="application/json",
                                    headers={"Stripe-Signature": f"t={stamp},v1={signature}"})

    def place(self):
        data = self.order(payment_method="online")
        self.assertEqual(data["payment_url"], "https://pay.example/cs_1")
        return Order.objects.get()

    def test_paid_only_after_signed_webhook(self):
        order = self.place()
        self.assertEqual(order.payment_status, "unpaid")
        self.assertEqual(self.webhook(secret="wrong").status_code, 400)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, "unpaid")
        self.assertEqual(self.webhook().status_code, 200)
        self.assertEqual(self.webhook().status_code, 200)  # a repeated delivery changes nothing
        order.refresh_from_db()
        self.assertEqual(order.payment_status, "paid")
        self.assertEqual(order.events.filter(kind="payment").count(), 1)

    def test_wrong_amount_is_not_accepted(self):
        order = self.place()
        self.webhook(amount_total=100)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, "unpaid")

    def test_return_page_asks_the_gateway(self):
        order = self.place()
        page = f"/api/orders/{order.token}/?payment=return"
        with mock.patch.object(StripeGateway, "check", return_value=GatewayResult("cs_1")):
            self.assertEqual(self.client.get(page).data["payment_status"], "unpaid")
        with mock.patch.object(StripeGateway, "check", return_value=GatewayResult("cs_1", True, False, 1100, "USD", "pi_1")):
            self.assertEqual(self.client.get(page).data["payment_status"], "paid")

    def test_kitchen_waits_for_payment(self):
        order = self.place()
        staff = self.client_for("manager")
        url = f"/api/admin/orders/{order.pk}/"
        self.assertEqual(staff.post(f"{url}status/", {"status": "confirmed"}).data["code"], "unpaid")
        self.assertEqual(staff.post(f"{url}record-cash/").status_code, 400)
        self.webhook()
        self.assertEqual(staff.post(f"{url}status/", {"status": "confirmed"}).status_code, 200)
        with mock.patch.object(StripeGateway, "refund") as refund:
            self.assertEqual(staff.post(f"{url}refund/").data["payment_status"], "refunded")
            refund.assert_called_once()

    def test_expired_page_cancels_the_order(self):
        order = self.place()
        self.webhook("checkout.session.expired", payment_status="unpaid", status="expired")
        order.refresh_from_db()
        self.assertEqual((order.status, order.payment_status), ("cancelled", "failed"))

    def test_not_offered_without_a_key(self):
        with override_settings(STRIPE_SECRET_KEY=""):
            self.assertFalse(self.client.get("/api/site/").data["payment_methods"]["online"])
