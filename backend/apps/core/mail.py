import logging

from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def send(to, subject, body):
    """Mail trouble is logged and never undoes an order or a sign-up."""
    try:
        send_mail(subject.replace("\n", " "), body, None, [to])
    except Exception:
        logger.exception("Email %r could not be sent", subject)
        return False
    return True
