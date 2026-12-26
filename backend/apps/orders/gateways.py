"""Online payment providers. Adding one means adding a class here and naming it in PAYMENT_GATEWAY."""
from dataclasses import dataclass

import stripe
from django.conf import settings

from apps.core.exceptions import Problem


@dataclass
class GatewayResult:
    session_id: str
    paid: bool = False
    expired: bool = False
    amount_minor: int = 0
    currency: str = ""
    transaction_id: str = ""


class GatewayError(Problem):
    status_code = 502

    def __init__(self, message="The payment service did not answer. Please try again in a moment."):
        super().__init__(message, "gateway")


# Currencies Stripe counts in whole units.
WHOLE_UNIT = {"BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"}


def to_minor(amount, currency):
    return int(amount if currency.upper() in WHOLE_UNIT else amount * 100)


class StripeGateway:
    name = "stripe"

    def configured(self):
        return bool(settings.STRIPE_SECRET_KEY)

    @property
    def client(self):
        return stripe.StripeClient(settings.STRIPE_SECRET_KEY)

    def start(self, order, return_url):
        """Opens a hosted payment page. Returns (session id, address to send the customer to)."""
        try:
            session = self.client.v1.checkout.sessions.create(
                {
                    "mode": "payment",
                    "customer_email": order.email,
                    "client_reference_id": order.number,
                    "metadata": {"order": order.number},
                    "line_items": [
                        {
                            "quantity": 1,
                            "price_data": {
                                "currency": order.currency_code.lower(),
                                "unit_amount": to_minor(order.total, order.currency_code),
                                "product_data": {"name": f"Order {order.number}"},
                            },
                        }
                    ],
                    "success_url": f"{return_url}?payment=return",
                    "cancel_url": f"{return_url}?payment=cancelled",
                }
            )
        except stripe.StripeError as exc:
            raise GatewayError() from exc
        return session.id, session.url

    def _result(self, session):
        return GatewayResult(
            session_id=session["id"],
            paid=session["payment_status"] == "paid",
            expired=session["status"] == "expired",
            amount_minor=session["amount_total"] or 0,
            currency=(session["currency"] or "").upper(),
            transaction_id=str(session["payment_intent"] or ""),
        )

    def check(self, session_id):
        """Asks the gateway directly; the browser's word is never taken."""
        try:
            return self._result(self.client.v1.checkout.sessions.retrieve(session_id))
        except stripe.StripeError as exc:
            raise GatewayError() from exc

    def read_webhook(self, body, signature):
        """Verified event, or None when it is one we do not follow."""
        if not settings.STRIPE_WEBHOOK_SECRET:
            raise Problem("Webhooks are not configured.", "webhook")
        try:
            event = stripe.Webhook.construct_event(body, signature, settings.STRIPE_WEBHOOK_SECRET)
        except (ValueError, stripe.SignatureVerificationError) as exc:
            raise Problem("Signature check failed.", "webhook") from exc
        if event["type"] not in (
            "checkout.session.completed",
            "checkout.session.async_payment_succeeded",
            "checkout.session.expired",
        ):
            return None
        return self._result(event["data"]["object"])

    def close(self, session_id):
        """Stops an unpaid page from being paid later."""
        try:
            self.client.v1.checkout.sessions.expire(session_id)
        except stripe.StripeError as exc:
            raise GatewayError() from exc

    def refund(self, payment):
        try:
            self.client.v1.refunds.create(
                {"payment_intent": payment.transaction_id}, {"idempotency_key": f"refund-{payment.pk}"}
            )
        except stripe.StripeError as exc:
            raise GatewayError("The refund was not accepted by the payment service. Nothing was changed.") from exc


GATEWAYS = {"stripe": StripeGateway}


def get_gateway():
    return GATEWAYS[settings.PAYMENT_GATEWAY]()


def online_payment_available(delivery_settings):
    known = settings.PAYMENT_GATEWAY in GATEWAYS
    return bool(delivery_settings.online_enabled and known and get_gateway().configured())
