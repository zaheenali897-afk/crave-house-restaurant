from rest_framework.permissions import BasePermission

RANK = {"customer": 0, "kitchen": 1, "manager": 2, "owner": 3}


class _AtLeast(BasePermission):
    role = "owner"
    message = "Your account does not have access to this."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and RANK[user.role] >= RANK[self.role])


class IsKitchen(_AtLeast):
    role = "kitchen"


class IsManager(_AtLeast):
    role = "manager"


class IsOwner(_AtLeast):
    role = "owner"
