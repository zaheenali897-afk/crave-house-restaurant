from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.middleware.csrf import get_token
from rest_framework import status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.cart.services import adopt_guest_cart
from apps.core.exceptions import Problem
from apps.core.throttles import WriteThrottle

from .serializers import AddressSerializer, ProfileSerializer, SignupSerializer, UserSerializer, check_password
from .services import send_password_reset, settle_default_address, user_for_reset


def signed_in(request, user):
    """Signs in, brings the guest basket along and hands out the new CSRF token."""
    guest_cart_id = request.session.get("cart_id")
    login(request._request, user, backend="django.contrib.auth.backends.ModelBackend")
    adopt_guest_cart(request._request, user, guest_cart_id)
    return Response({"csrf": get_token(request._request), "user": UserSerializer(user).data})


class LoginView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "login"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = authenticate(request._request, username=email, password=str(request.data.get("password", "")))
        if user is None:
            raise Problem("That email and password do not match an account.", "bad_login")
        return signed_in(request, user)


class SignupView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "signup"

    def post(self, request):
        form = SignupSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        return signed_in(request, form.save())


class LogoutView(APIView):
    def post(self, request):
        logout(request._request)
        return Response({"csrf": get_token(request._request), "user": None})


class PasswordResetView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "password_reset"

    def post(self, request):
        send_password_reset(str(request.data.get("email", "")).strip())
        return Response({"message": "If there is an account for that address, a reset link is on its way."})


class PasswordResetConfirmView(APIView):
    throttle_classes = [WriteThrottle]
    throttle_scope = "login"

    def post(self, request):
        user = user_for_reset(str(request.data.get("uid", "")), str(request.data.get("token", "")))
        if not user:
            raise Problem("This reset link has expired or was already used. Ask for a new one.", "bad_token")
        password = str(request.data.get("password", ""))
        try:
            check_password(password, user)
        except ValidationError as exc:
            raise Problem(str(exc.detail[0]), errors={"password": str(exc.detail[0])}) from exc
        user.set_password(password)
        user.save(update_fields=["password"])
        return Response({"message": "Your password is changed. You can sign in now."})


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        form = ProfileSerializer(request.user, data=request.data)
        form.is_valid(raise_exception=True)
        return Response(UserSerializer(form.save()).data)


class PasswordChangeView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [WriteThrottle]
    throttle_scope = "login"

    def post(self, request):
        user = request.user
        if not user.check_password(str(request.data.get("current_password", ""))):
            text = "That is not your current password."
            raise Problem(text, errors={"current_password": text})
        password = str(request.data.get("password", ""))
        try:
            check_password(password, user)
        except ValidationError as exc:
            raise Problem(str(exc.detail[0]), errors={"password": str(exc.detail[0])}) from exc
        user.set_password(password)
        user.save(update_fields=["password"])
        update_session_auth_hash(request._request, user)
        return Response({"csrf": get_token(request._request), "message": "Your password is changed."})


class AddressViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = AddressSerializer
    pagination_class = None

    def get_queryset(self):
        return self.request.user.addresses.all()

    def perform_create(self, serializer):
        if self.get_queryset().count() >= 20:
            raise Problem("You can keep up to 20 addresses.")
        settle_default_address(self.request.user, serializer.save(user=self.request.user))

    def perform_update(self, serializer):
        settle_default_address(self.request.user, serializer.save())

    def destroy(self, request, *args, **kwargs):
        self.get_object().delete()
        settle_default_address(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
