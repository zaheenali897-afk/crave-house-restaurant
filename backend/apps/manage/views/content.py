from django.conf import settings
from django.db import transaction
from django.db.models import Q
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.content.models import HomepageSection, NavLink
from apps.content.section_types import SECTION_TYPES, image_ids
from apps.core.images import BadImage, asset_data, create_asset, delete_asset_files
from apps.core.models import MediaAsset
from apps.core.exceptions import Conflict, Problem
from apps.core.pagination import PagePagination
from apps.core.permissions import IsManager
from apps.core.serializers import MediaAssetSerializer

from ..serializers import NavLinkSerializer, SectionSerializer
from .base import ManagedViewSet


class SectionViewSet(ManagedViewSet):
    serializer_class = SectionSerializer
    queryset = HomepageSection.objects.all()
    noun, page = "homepage section", "/admin/homepage"

    def describe(self, instance):
        return SECTION_TYPES[instance.kind]["label"]


class SectionTypesView(APIView):
    permission_classes = [IsManager]

    def get(self, request):
        used = set(HomepageSection.objects.values_list("kind", flat=True))
        ids = set().union(*(image_ids(s.content) for s in HomepageSection.objects.all()), set())
        return Response(
            {
                "types": [
                    {"kind": k, "can_add": k not in used or spec.get("repeatable", False), **spec}
                    for k, spec in SECTION_TYPES.items()
                ],
                "pictures": {a.pk: asset_data(a) for a in MediaAsset.objects.filter(pk__in=ids)},
            }
        )


class NavLinkViewSet(ManagedViewSet):
    serializer_class = NavLinkSerializer
    queryset = NavLink.objects.all()
    noun, page = "link", "/admin/navigation"

    def describe(self, instance):
        return instance.label


class MediaViewSet(ManagedViewSet):
    serializer_class = MediaAssetSerializer
    pagination_class = PagePagination
    noun, page = "picture", "/admin/media"

    def get_parsers(self):
        return [MultiPartParser()] if self.request and self.request.method == "POST" else super().get_parsers()

    def get_queryset(self):
        q = self.request.query_params.get("q", "")
        return MediaAsset.objects.filter(Q(title__icontains=q) | Q(alt__icontains=q)) if q else MediaAsset.objects.all()

    def check_writable(self):
        if settings.MEDIA_READ_ONLY:
            raise Problem(
                "Pictures cannot be added or deleted yet. Add S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY to the site's settings first.",
                "storage_read_only",
            )

    def create(self, request, *args, **kwargs):
        self.check_writable()
        upload = request.FILES.get("file")
        if not upload:
            raise Problem("Choose a picture to upload.")
        title = request.data.get("title") or upload.name.rsplit(".", 1)[0].replace("-", " ").replace("_", " ")
        try:
            asset = create_asset(upload, title=title, alt=request.data.get("alt", ""), user=request.user)
        except BadImage as exc:
            raise Problem(str(exc), "bad_image") from exc
        self.note("Added", asset)
        return Response(MediaAssetSerializer(asset).data, status=201)

    def perform_destroy(self, instance):
        self.check_writable()
        for section in HomepageSection.objects.all():
            if instance.pk in image_ids(section.content):
                label = SECTION_TYPES[section.kind]["label"]
                raise Conflict(f"This picture is used on the homepage ({label}). Replace it there first.", "in_use")
        # Collected before the row goes; files are removed only once the delete really happened.
        copy = MediaAsset.objects.get(pk=instance.pk)
        with transaction.atomic():
            super().perform_destroy(instance)
            transaction.on_commit(lambda: delete_asset_files(copy))

