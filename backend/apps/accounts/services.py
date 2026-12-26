from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from apps.core.mail import send
from apps.core.models import SiteSettings

from .models import Address, User


def send_password_reset(email):
    """Quiet when the address is unknown, so the form cannot be used to discover accounts."""
    user = User.objects.filter(email__iexact=email, is_active=True).first()
    if not user:
        return
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    link = f"{settings.SITE_URL}/reset-password/{uid}/{default_token_generator.make_token(user)}"
    name = SiteSettings.load().site_name
    send(
        user.email,
        f"Reset your {name} password",
        f"Hello {user.name},\n\nOpen this link to choose a new password:\n{link}\n\n"
        "The link works once and expires in three days. If you did not ask for it, ignore this email.",
    )


def user_for_reset(uid, token):
    try:
        user = User.objects.get(pk=force_str(urlsafe_base64_decode(uid)), is_active=True)
    except (User.DoesNotExist, ValueError, OverflowError, UnicodeDecodeError):
        return None
    return user if default_token_generator.check_token(user, token) else None


def settle_default_address(user, chosen=None):
    """Exactly one default address whenever there is any."""
    addresses = Address.objects.filter(user=user)
    if chosen and chosen.is_default:
        addresses.exclude(pk=chosen.pk).update(is_default=False)
    elif not addresses.filter(is_default=True).exists():
        first = addresses.first()
        if first:
            Address.objects.filter(pk=first.pk).update(is_default=True)
