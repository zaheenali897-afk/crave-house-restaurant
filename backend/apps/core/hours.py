"""Opening hours: storage shape, validation and the "are we open" question."""
import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
CLOCK = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def default_opening_hours():
    return {day: {"closed": False, "open": "12:00", "close": "23:30"} for day in DAYS}


def clean_opening_hours(value):
    """Returns tidy hours or raises ValueError with a message fit for a form."""
    if not isinstance(value, dict):
        raise ValueError("Opening hours are not in the expected shape.")
    tidy = {}
    for day in DAYS:
        entry = value.get(day) or {}
        closed = bool(entry.get("closed"))
        opens, closes = str(entry.get("open", "")), str(entry.get("close", ""))
        if not closed and not (CLOCK.match(opens) and CLOCK.match(closes)):
            raise ValueError(f"Give an opening and a closing time for {day.title()}, or mark it closed.")
        if not closed and opens == closes:
            raise ValueError(f"{day.title()} opens and closes at the same time.")
        tidy[day] = {"closed": closed, "open": opens, "close": closes}
    return tidy


def _span(date, entry, zone):
    if not entry or entry.get("closed"):
        return None
    opens = datetime.strptime(entry["open"], "%H:%M").time()
    closes = datetime.strptime(entry["close"], "%H:%M").time()
    start = datetime.combine(date, opens, zone)
    end = datetime.combine(date + timedelta(days=1 if closes <= opens else 0), closes, zone)
    return start, end


def is_open(hours, timezone, now=None):
    """Handles late nights: 18:00 to 02:00 is still open at 01:00 the next day."""
    zone = ZoneInfo(timezone)
    now = now.astimezone(zone) if now else datetime.now(zone)
    for back in (0, 1):
        date = now.date() - timedelta(days=back)
        span = _span(date, hours.get(DAYS[date.weekday()]), zone)
        if span and span[0] <= now < span[1]:
            return True
    return False
