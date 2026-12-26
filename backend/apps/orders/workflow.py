"""Which status may follow which. The dashboard shows only the steps returned here."""
from .models import Order

S = Order.Status

STEPS = {
    S.PENDING: [S.CONFIRMED],
    S.CONFIRMED: [S.PREPARING],
    S.PREPARING: [S.READY],
    S.READY: [S.OUT_FOR_DELIVERY],
    S.OUT_FOR_DELIVERY: [S.COMPLETED],
    S.COMPLETED: [],
    S.CANCELLED: [],
}


def next_statuses(order):
    steps = list(STEPS[order.status])
    if order.status == S.READY and order.fulfilment == Order.Fulfilment.PICKUP:
        steps = [S.COMPLETED]
    if waiting_for_payment(order):
        steps = []
    if order.status not in (S.COMPLETED, S.CANCELLED):
        steps.append(S.CANCELLED)
    return steps


def waiting_for_payment(order):
    """The kitchen never starts on an online order before the gateway confirms the money."""
    return order.payment_method == Order.Method.ONLINE and order.payment_status != Order.PaymentStatus.PAID
