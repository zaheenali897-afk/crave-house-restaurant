from rest_framework.generics import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.exceptions import Problem
from apps.core.throttles import WriteThrottle
from apps.promotions.models import Coupon

from . import services
from .models import CartItem
from .serializers import quote_data


def fulfilment_of(request):
    return "pickup" if request.query_params.get("fulfilment") == "pickup" else "delivery"


def cart_response(request, cart, status=200):
    return Response(quote_data(services.quote(cart, fulfilment_of(request))), status=status)


class CartView(APIView):
    def get(self, request):
        return cart_response(request, services.find_cart(request))

    def delete(self, request):
        cart = services.find_cart(request)
        if cart:
            cart.items.all().delete()
        return cart_response(request, cart)


class CartItemsView(APIView):
    def post(self, request):
        data = request.data
        cart = services.get_or_create_cart(request)
        services.add_item(
            cart, data.get("product_id"), data.get("variation_id"), data.get("addon_ids"), data.get("quantity", 1)
        )
        return cart_response(request, cart, 201)


class CartItemView(APIView):
    def get_item(self, request, pk):
        return get_object_or_404(CartItem, pk=pk, cart=services.find_cart(request))

    def patch(self, request, pk):
        item = self.get_item(request, pk)
        services.update_item(item, request.data)
        return cart_response(request, item.cart)

    def delete(self, request, pk):
        item = self.get_item(request, pk)
        cart = item.cart
        item.delete()
        return cart_response(request, cart)


class CartCouponView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "coupon"

    def post(self, request):
        cart = services.find_cart(request)
        if not cart or not cart.items.exists():
            raise Problem("Add something to your basket first.")
        code = str(request.data.get("code", "")).strip().upper()
        coupon = Coupon.objects.filter(code=code).first()
        if not coupon:
            raise Problem("We do not know that code.", "coupon")
        previous, cart.coupon = cart.coupon, coupon
        result = services.quote(cart, fulfilment_of(request))
        if result.coupon_issue:
            cart.coupon = previous
            raise Problem(result.coupon_issue, "coupon")
        cart.save(update_fields=["coupon", "updated_at"])
        return Response(quote_data(result))

    def delete(self, request):
        cart = services.find_cart(request)
        if cart:
            cart.coupon = None
            cart.save(update_fields=["coupon", "updated_at"])
        return cart_response(request, cart)
