from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.models import Product
from apps.core.exceptions import Problem
from apps.core.throttles import WriteThrottle

from .models import Review
from .serializers import MyReviewSerializer, SubmitReviewSerializer


class MyReviewsView(APIView):
    """A customer's reviews, and the products from completed orders still waiting for one."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [WriteThrottle]
    throttle_scope = "review"

    def bought(self, user):
        return Product.objects.filter(order_items__order__user=user, order_items__order__status="completed").distinct()

    def get(self, request):
        mine = Review.objects.filter(user=request.user).select_related("product")
        waiting = self.bought(request.user).exclude(pk__in=mine.filter(product__isnull=False).values("product_id"))
        return Response(
            {
                "reviews": MyReviewSerializer(mine, many=True).data,
                "to_review": [{"id": p.pk, "name": p.name, "slug": p.slug} for p in waiting],
            }
        )

    def post(self, request):
        form = SubmitReviewSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if not self.bought(request.user).filter(pk=data["product_id"]).exists():
            raise Problem("You can review a product once an order with it is completed.", "not_bought")
        if Review.objects.filter(user=request.user, product_id=data["product_id"]).exists():
            raise Problem("You already reviewed this product.", "duplicate")
        review = Review.objects.create(
            user=request.user, name=request.user.name, product_id=data["product_id"], rating=data["rating"],
            body=data["body"], is_verified=True,
        )
        return Response(MyReviewSerializer(review).data, status=201)
