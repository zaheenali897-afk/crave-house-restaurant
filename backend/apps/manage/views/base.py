from django.db import transaction
from django.db.models import ProtectedError
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core import activity
from apps.core.exceptions import Conflict, Problem
from apps.core.permissions import IsManager


class ManagedViewSet(viewsets.ModelViewSet):
    """Create, edit, delete and reorder, each noted in the activity log."""

    permission_classes = [IsManager]
    pagination_class = None
    noun = "record"
    page = ""  # dashboard address for the activity log

    def describe(self, instance):
        return str(instance)

    def note(self, verb, instance):
        activity.log(self.request.user, f"{verb} {self.noun} {self.describe(instance)}", self.page)

    def perform_create(self, serializer):
        self.note("Added", serializer.save())

    def perform_update(self, serializer):
        self.note("Updated", serializer.save())

    def perform_destroy(self, instance):
        name = self.describe(instance)
        try:
            instance.delete()
        except ProtectedError as exc:
            raise Conflict(f"{name} is still in use and cannot be deleted.", "in_use") from exc
        activity.log(self.request.user, f"Deleted {self.noun} {name}", self.page)

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            raise Problem("Send the new order as a list of ids.")
        model = self.get_queryset().model
        with transaction.atomic():
            for position, pk in enumerate(ids):
                model.objects.filter(pk=pk).update(sort_order=position)
        activity.log(request.user, f"Changed the order of {self.noun}s", self.page)
        return Response({"ok": True})
