from datetime import date

from django.db.models import Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core import activity
from apps.core.exceptions import Problem
from apps.core.pagination import PagePagination
from apps.core.permissions import IsKitchen, IsManager
from apps.orders import services
from apps.orders.models import Order

from ..reports import day_range
from ..serializers import OrderAdminRowSerializer, OrderAdminSerializer


class OrderViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Orders are never edited or deleted here, only moved along through services."""

    permission_classes = [IsKitchen]
    pagination_class = PagePagination

    def get_serializer_class(self):
        return OrderAdminRowSerializer if self.action == "list" else OrderAdminSerializer

    def get_queryset(self):
        orders = Order.objects.prefetch_related("items__image", "items__product")
        if self.action != "list":
            return orders
        params = self.request.query_params
        if params.get("q"):
            q = params["q"].strip()
            orders = orders.filter(
                Q(number__icontains=q) | Q(customer_name__icontains=q) | Q(email__icontains=q) | Q(phone__icontains=q)
            )
        if params.get("status") == "active":
            orders = orders.exclude(status__in=["completed", "cancelled"])
        elif params.get("status") in Order.Status.values:
            orders = orders.filter(status=params["status"])
        if params.get("payment") in Order.PaymentStatus.values:
            orders = orders.filter(payment_status=params["payment"])
        if params.get("fulfilment") in Order.Fulfilment.values:
            orders = orders.filter(fulfilment=params["fulfilment"])
        try:
            if params.get("from"):
                orders = orders.filter(created_at__gte=day_range(date.fromisoformat(params["from"]))[0])
            if params.get("to"):
                orders = orders.filter(created_at__lt=day_range(date.fromisoformat(params["to"]))[1])
        except ValueError as exc:
            raise Problem("Those dates could not be read.") from exc
        return orders

    def answer(self, order, message):
        activity.log(self.request.user, f"{message} {order.number}", f"/admin/orders/{order.pk}")
        return Response(OrderAdminSerializer(self.get_queryset().get(pk=order.pk)).data)

    @action(detail=True, methods=["post"])
    def status(self, request, pk=None):
        order = services.change_status(
            self.get_object(), request.data.get("status"), request.user, str(request.data.get("message", ""))[:500]
        )
        return self.answer(order, f"{order.get_status_display()}: order")

    @action(detail=True, methods=["post"])
    def note(self, request, pk=None):
        order = self.get_object()
        services.add_note(order, str(request.data.get("message", "")), request.user)
        return self.answer(order, "Added a note to order")

    @action(detail=True, methods=["post"], url_path="record-cash")
    def record_cash(self, request, pk=None):
        return self.answer(services.record_cash(self.get_object(), request.user), "Recorded cash for order")

    @action(detail=True, methods=["post"], permission_classes=[IsManager])
    def refund(self, request, pk=None):
        return self.answer(services.refund(self.get_object(), request.user), "Refunded order")

    @action(detail=True, methods=["post"], url_path="check-payment")
    def check_payment(self, request, pk=None):
        return self.answer(services.refresh_online_payment(self.get_object()), "Checked the payment of order")
