from rest_framework.generics import ListAPIView, get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cart.services import find_cart
from apps.core.throttles import WriteThrottle

from . import services
from .gateways import GatewayError, get_gateway
from .models import Order
from .serializers import CheckoutSerializer, OrderRowSerializer, OrderSerializer


class CheckoutView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "checkout"

    def post(self, request):
        form = CheckoutSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        user = request.user if request.user.is_authenticated else None
        order = services.place_order(find_cart(request), form.validated_data, user)
        payment_url = None
        if order.payment_method == Order.Method.ONLINE:
            try:
                payment_url = services.start_online_payment(order)
            except GatewayError:
                payment_url = None  # the order page says it is unpaid and offers to try again
        return Response({"token": order.token, "number": order.number, "payment_url": payment_url}, status=201)


class OrderView(APIView):
    """Opened with the unguessable token from the confirmation page or email."""

    def get(self, request, token):
        order = get_object_or_404(Order, token=token)
        if request.query_params.get("payment") == "return":
            try:
                services.refresh_online_payment(order)
            except GatewayError:
                pass  # still shown as unpaid; the webhook or the next visit settles it
        order = Order.objects.prefetch_related("items__image", "items__product", "events").get(pk=order.pk)
        return Response(OrderSerializer(order).data)


class PayView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "checkout"

    def post(self, request, token):
        return Response({"payment_url": services.start_online_payment(get_object_or_404(Order, token=token))})


class MyOrdersView(ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = OrderRowSerializer

    def get_queryset(self):
        return Order.objects.filter(user=self.request.user).prefetch_related("items")


class PaymentWebhookView(APIView):
    """Called by the gateway. The signature is the proof, so no session or CSRF is involved."""

    authentication_classes = []

    def post(self, request):
        gateway = get_gateway()
        result = gateway.read_webhook(request._request.body, request.headers.get("Stripe-Signature", ""))
        if result:
            services.apply_gateway_result(result)
        return Response({"received": True})
