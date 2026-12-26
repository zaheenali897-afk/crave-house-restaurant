from rest_framework import serializers

from .models import Review


class PublicReviewSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", default="")

    class Meta:
        model = Review
        fields = ["id", "name", "rating", "body", "is_verified", "product_name", "created_at"]


class SubmitReviewSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    rating = serializers.IntegerField(min_value=1, max_value=5)
    body = serializers.CharField(min_length=10, max_length=1200)


class MyReviewSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", default="")

    class Meta:
        model = Review
        fields = ["id", "product_id", "product_name", "rating", "body", "status", "created_at"]
