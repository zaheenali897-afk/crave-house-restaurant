from .models import ActivityLog


def log(actor, message, link=""):
    ActivityLog.objects.create(
        actor=actor if actor and actor.is_authenticated else None, message=message[:240], link=link
    )
