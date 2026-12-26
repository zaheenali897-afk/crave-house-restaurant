"""Every API error leaves in one shape: {"message", "code", "errors": {field: message}}."""
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.views import exception_handler


class Conflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"
    default_detail = "This changed while you were working. Please review and try again."


class Problem(APIException):
    """A business rule said no."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "invalid"

    def __init__(self, message, code=None, errors=None):
        super().__init__(message, code)
        self.errors = errors or {}


def _flatten(detail, prefix=""):
    if isinstance(detail, dict):
        found = {}
        for key, value in detail.items():
            name = prefix if key == "non_field_errors" else f"{prefix}.{key}" if prefix else str(key)
            found.update(_flatten(value, name or "form"))
        return found
    if isinstance(detail, list):
        found = {}
        for index, value in enumerate(detail):
            if isinstance(value, (dict, list)):
                found.update(_flatten(value, f"{prefix}.{index}" if prefix else str(index)))
            else:
                found.setdefault(prefix or "form", str(value))
        return found
    return {prefix or "form": str(detail)}


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, ValidationError):
        errors = _flatten(exc.detail)
        message = errors.get("form") or next(iter(errors.values()), "Please check the form.")
        response.data = {"message": message, "code": "invalid", "errors": errors}
    else:
        detail = getattr(exc, "detail", None) or response.data.get("detail", "Something went wrong.")
        response.data = {
            "message": str(detail),
            "code": getattr(detail, "code", "error"),
            "errors": getattr(exc, "errors", {}),
        }
    return response
