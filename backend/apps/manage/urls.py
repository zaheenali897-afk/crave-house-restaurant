"""Every address below demands a signed-in team member; see each view's permission_classes."""
from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import catalog, content, marketing, orders, people, settings

router = SimpleRouter()
router.register("products", catalog.ProductViewSet, "m-product")
router.register("categories", catalog.CategoryViewSet, "m-category")
router.register("addon-groups", catalog.AddonGroupViewSet, "m-addon-group")
router.register("orders", orders.OrderViewSet, "m-order")
router.register("customers", people.CustomerViewSet, "m-customer")
router.register("team", people.TeamViewSet, "m-team")
router.register("reviews", marketing.ReviewViewSet, "m-review")
router.register("coupons", marketing.CouponViewSet, "m-coupon")
router.register("promotions", marketing.PromotionViewSet, "m-promotion")
router.register("banners", marketing.BannerViewSet, "m-banner")
router.register("subscribers", marketing.SubscriberViewSet, "m-subscriber")
router.register("sections", content.SectionViewSet, "m-section")
router.register("nav-links", content.NavLinkViewSet, "m-nav-link")
router.register("media", content.MediaViewSet, "m-media")

urlpatterns = [
    path("dashboard/", settings.DashboardView.as_view()),
    path("queue/", settings.QueueView.as_view()),
    path("section-types/", content.SectionTypesView.as_view()),
    path("settings/site/", settings.SiteSettingsView.as_view()),
    path("settings/restaurant/", settings.RestaurantSettingsView.as_view()),
    path("settings/delivery/", settings.DeliverySettingsView.as_view()),
    path("", include(router.urls)),
]
