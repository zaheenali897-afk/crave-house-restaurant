from django.conf import settings
from django.urls import include, path, re_path

from apps.core import spa, views as core_views

api = [
    path("", include("apps.core.urls")),
    path("auth/", include("apps.accounts.urls")),
    path("catalog/", include("apps.catalog.urls")),
    path("cart/", include("apps.cart.urls")),
    path("orders/", include("apps.orders.urls")),
    path("reviews/", include("apps.reviews.urls")),
    path("content/", include("apps.content.urls")),
    path("admin/", include("apps.manage.urls")),
    re_path(r"^.*$", core_views.ApiNotFound.as_view()),
]

urlpatterns = [
    path("api/", include(api)),
    path("robots.txt", spa.robots),
    path("sitemap.xml", spa.sitemap),
]

if settings.SERVE_MEDIA:
    urlpatterns.append(re_path(r"^media/(?P<path>.+)$", core_views.serve_media))

# Everything else is a page of the React app.
urlpatterns.append(re_path(r"^(?!static/|media/|api/).*$", spa.index))
