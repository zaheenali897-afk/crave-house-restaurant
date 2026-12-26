from django.urls import path

from . import views

urlpatterns = [
    path("", views.CartView.as_view()),
    path("items/", views.CartItemsView.as_view()),
    path("items/<int:pk>/", views.CartItemView.as_view()),
    path("coupon/", views.CartCouponView.as_view()),
]
