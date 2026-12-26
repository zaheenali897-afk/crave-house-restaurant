from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("addresses", views.AddressViewSet, "address")

urlpatterns = [
    path("login/", views.LoginView.as_view()),
    path("signup/", views.SignupView.as_view()),
    path("logout/", views.LogoutView.as_view()),
    path("password-reset/", views.PasswordResetView.as_view()),
    path("password-reset/confirm/", views.PasswordResetConfirmView.as_view()),
    path("password/", views.PasswordChangeView.as_view()),
    path("profile/", views.ProfileView.as_view()),
    path("", include(router.urls)),
]
