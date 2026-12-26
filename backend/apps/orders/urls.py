from django.urls import path

from . import views

urlpatterns = [
    path("checkout/", views.CheckoutView.as_view()),
    path("mine/", views.MyOrdersView.as_view()),
    path("webhooks/payment/", views.PaymentWebhookView.as_view()),
    path("<uuid:token>/", views.OrderView.as_view()),
    path("<uuid:token>/pay/", views.PayView.as_view()),
]
