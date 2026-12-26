from django.urls import path

from . import views

urlpatterns = [
    path("session/", views.SessionView.as_view()),
    path("site/", views.SiteView.as_view()),
]
