from decimal import ROUND_HALF_UP, Decimal

ZERO = Decimal("0")


def quantize(amount, decimals):
    """Rounds to the currency's smallest unit (none for rupees, cents for dollars)."""
    return Decimal(amount).quantize(Decimal(1).scaleb(-decimals), rounding=ROUND_HALF_UP)


def display(amount, symbol, decimals):
    space = " " if symbol and symbol[-1].isalpha() else ""
    return f"{symbol}{space}{quantize(amount, decimals):,}"
