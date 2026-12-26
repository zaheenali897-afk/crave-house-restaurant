from django.urls import path

from . import views

urlpatterns = [
    path("home/", views.HomeView.as_view()),
    path("menu-banner/", views.MenuBannerView.as_view()),
    path("newsletter/", views.NewsletterView.as_view()),
]
