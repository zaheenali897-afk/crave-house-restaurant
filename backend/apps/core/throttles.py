from rest_framework.throttling import ScopedRateThrottle


class WriteThrottle(ScopedRateThrottle):
    """Counts changes only; reading a page never uses up the allowance."""

    def allow_request(self, request, view):
        return True if request.method in ("GET", "HEAD", "OPTIONS") else super().allow_request(request, view)
