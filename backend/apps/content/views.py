from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.throttles import WriteThrottle
from apps.promotions.models import Banner
from apps.promotions.serializers import BannerSerializer

from .models import NewsletterSubscriber
from .services import homepage


class HomeView(APIView):
    def get(self, request):
        return Response({"sections": homepage()})


class MenuBannerView(APIView):
    def get(self, request):
        banner = Banner.objects.live().filter(placement=Banner.Placement.MENU).select_related("image").first()
        return Response({"banner": BannerSerializer(banner).data if banner else None})


class EmailForm(serializers.Serializer):
    email = serializers.EmailField()


class NewsletterView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "newsletter"

    def post(self, request):
        form = EmailForm(data=request.data)
        form.is_valid(raise_exception=True)
        NewsletterSubscriber.objects.get_or_create(email=form.validated_data["email"].lower())
        return Response({"message": "You are on the list."}, status=201)
