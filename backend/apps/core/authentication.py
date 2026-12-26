from rest_framework.authentication import SessionAuthentication


class CsrfSessionAuthentication(SessionAuthentication):
    """Session login, with CSRF checked for guests too: the basket and login forms are worth protecting."""

    def authenticate(self, request):
        user = getattr(request._request, "user", None)
        self.enforce_csrf(request)
        if not user or not user.is_active:
            return None
        return user, None

    def authenticate_header(self, request):
        return "Session"
