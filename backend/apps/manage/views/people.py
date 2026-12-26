from django.db.models import Count, Q, Sum
from rest_framework import mixins, viewsets
from rest_framework.response import Response

from apps.accounts.models import CustomerProfile, User
from apps.core import activity
from apps.core.exceptions import Problem
from apps.core.pagination import PagePagination
from apps.core.permissions import IsManager, IsOwner

from ..serializers import CustomerDetailSerializer, CustomerRowSerializer, OrderAdminRowSerializer, TeamSerializer

PAID = Q(orders__payment_status="paid") & ~Q(orders__status="cancelled")


class CustomerViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsManager]
    pagination_class = PagePagination

    def get_serializer_class(self):
        return CustomerRowSerializer if self.action == "list" else CustomerDetailSerializer

    def get_queryset(self):
        people = User.objects.filter(role=User.Role.CUSTOMER).select_related("profile").annotate(
            order_count=Count("orders"), spent=Sum("orders__total", filter=PAID)
        )
        q = self.request.query_params.get("q", "").strip()
        if q:
            people = people.filter(Q(name__icontains=q) | Q(email__icontains=q) | Q(profile__phone__icontains=q))
        state = self.request.query_params.get("state")
        if state in ("active", "blocked"):
            people = people.filter(is_active=state == "active")
        return people.order_by("-id")

    def answer(self, pk):
        person = self.get_queryset().get(pk=pk)
        orders = person.orders.prefetch_related("items")[:50]
        return Response({**CustomerDetailSerializer(person).data, "orders": OrderAdminRowSerializer(orders, many=True).data})

    def retrieve(self, request, pk=None):
        return self.answer(self.get_object().pk)

    def partial_update(self, request, pk=None):
        person = self.get_object()
        if "is_active" in request.data:
            person.is_active = request.data["is_active"] is True
            User.objects.filter(pk=person.pk).update(is_active=person.is_active)
            word = "Unblocked" if person.is_active else "Blocked"
            activity.log(request.user, f"{word} customer {person.name}", f"/admin/customers/{person.pk}")
        if "internal_note" in request.data:
            CustomerProfile.objects.update_or_create(
                user_id=person.pk, defaults={"internal_note": str(request.data["internal_note"])[:2000]}
            )
        return self.answer(person.pk)


class TeamViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Only the owner decides who works in the dashboard. People sign up first, then get a role by email."""

    permission_classes = [IsOwner]
    serializer_class = TeamSerializer
    pagination_class = None
    queryset = User.objects.exclude(role=User.Role.CUSTOMER).order_by("-role", "name")

    def create(self, request):
        person = User.objects.filter(email__iexact=str(request.data.get("email", "")).strip()).first()
        if not person:
            text = "Nobody has an account with this email. Ask them to sign up on the site first."
            raise Problem(text, errors={"email": text})
        return self._set_role(request, person, request.data.get("role"), 201)

    def partial_update(self, request, pk=None):
        person = User.objects.filter(pk=pk).first()
        if not person:
            raise Problem("That person no longer exists.")
        return self._set_role(request, person, request.data.get("role"))

    def _set_role(self, request, person, role, status=200):
        if role not in User.Role.values:
            raise Problem("Choose a role.", errors={"role": "Choose a role."})
        if person.pk == request.user.pk:
            raise Problem("You cannot change your own role.")
        person.role = role
        if role != User.Role.OWNER:
            person.is_superuser = False
        person.save(update_fields=["role", "is_superuser", "updated_at"])
        activity.log(request.user, f"Made {person.name} {person.get_role_display().lower()}", "/admin/settings/team")
        return Response(TeamSerializer(person).data, status=status)
