"""What each homepage section can hold. The dashboard builds its editing form from these definitions,
and every save is checked against them, so the two can never drift apart."""
from rest_framework import serializers

from apps.core.models import MediaAsset
from apps.core.serializers import validate_link


def text(name, label, limit=120, help="", required=False):
    return {"name": name, "type": "text", "label": label, "max": limit, "help": help, "required": required}


def area(name, label, limit=600, help=""):
    return {"name": name, "type": "textarea", "label": label, "max": limit, "help": help}


def image(name, label, help=""):
    return {"name": name, "type": "image", "label": label, "help": help}


def link(name, label):
    return {"name": name, "type": "link", "label": label, "max": 200, "help": "A page like /menu, or a full https:// address."}


def number(name, label, low, high, default, help=""):
    return {"name": name, "type": "number", "label": label, "min": low, "max": high, "default": default, "help": help}


def switch(name, label, default, help=""):
    return {"name": name, "type": "switch", "label": label, "default": default, "help": help}


def items(name, label, item_label, fields, limit, help=""):
    return {"name": name, "type": "list", "label": label, "item_label": item_label, "fields": fields, "max": limit, "help": help}


TITLE = text("title", "Heading", 80, required=True)
TEXT = area("text", "Text", 400)

SECTION_TYPES = {
    "hero": {
        "label": "Opening scene",
        "description": "The full-screen opening: a burger that comes apart as the visitor scrolls. Layer names show in both versions.",
        "fields": [
            text("headline", "Headline", 40, "Two to four short words look best.", True),
            area("description", "Text under the headline", 220),
            text("primary_label", "Main button", 30),
            link("primary_link", "Main button goes to"),
            text("secondary_label", "Second button", 30),
            link("secondary_link", "Second button goes to"),
            switch("film", "Play the glass dome film", True,
                   "The rendered 3D film of the House Stack. Turn it off to use your own burger and layer pictures below."),
            image("burger", "Whole burger", "Transparent PNG or WebP, 1600 px or wider. Same canvas size as the layers below."),
            text("scene_title", "Heading while the burger opens", 60),
            area("scene_text", "Text while the burger opens", 260),
            text("scene_link_label", "Scene button", 30),
            link("scene_link", "Scene button goes to"),
            items(
                "layers", "Burger layers, top to bottom", "Layer",
                [
                    text("name", "Name", 40, required=True),
                    text("note", "Short note", 90),
                    image("image", "Layer picture", "Transparent, drawn on the same canvas as the whole burger."),
                    number("shift", "How far it travels", -60, 60, 0, "Percent of the picture height. Negative moves up."),
                    number("anchor", "Where its label line starts", 0, 100, 50, "Percent from the top of the picture."),
                ],
                10,
            ),
        ],
    },
    "featured": {
        "label": "Featured dishes",
        "description": "Shows the products marked Featured.",
        "fields": [TITLE, TEXT, number("limit", "How many", 2, 6, 4)],
    },
    "bestsellers": {
        "label": "Best sellers",
        "description": "Shows the products marked Best seller.",
        "fields": [TITLE, TEXT, number("limit", "How many", 3, 12, 8)],
    },
    "categories": {
        "label": "Category explorer",
        "description": "The big list of menu categories. Edit names and pictures under Categories.",
        "fields": [TITLE],
    },
    "combos": {
        "label": "Combo meals",
        "description": "Products from one category, shown as large offers.",
        "fields": [
            TITLE, TEXT, {"name": "category", "type": "category", "label": "Take products from"},
            number("limit", "How many", 1, 6, 3),
        ],
    },
    "story": {
        "label": "Brand story",
        "description": "A long read with two pictures.",
        "repeatable": True,
        "fields": [TITLE, area("text", "Text", 1200, "Leave an empty line between paragraphs."),
                   image("image", "Large picture"), image("detail_image", "Small picture"), text("caption", "Small picture caption", 120)],
    },
    "ingredients": {
        "label": "Ingredient quality",
        "description": "A list where each line reveals its own picture.",
        "fields": [
            TITLE, TEXT,
            items("items", "Ingredients", "Ingredient",
                  [text("name", "Name", 50, required=True), text("note", "Detail", 160), image("image", "Picture")], 8),
        ],
    },
    "experience": {
        "label": "Restaurant experience",
        "description": "A sideways strip of large pictures.",
        "repeatable": True,
        "fields": [TITLE, TEXT, items("items", "Pictures", "Picture", [image("image", "Picture"), text("caption", "Caption", 120)], 8)],
    },
    "offers": {
        "label": "Offers",
        "description": "Shows the running promotions. Hidden while there are none.",
        "fields": [TITLE],
    },
    "banners": {
        "label": "Homepage banners",
        "description": "Shows the running homepage banners. Hidden while there are none.",
        "fields": [],
    },
    "reviews": {
        "label": "Customer reviews",
        "description": "Shows approved reviews marked Featured. Hidden while there are none.",
        "fields": [TITLE],
    },
    "delivery": {
        "label": "Ordering and delivery",
        "description": "How ordering works. Fees and times come from Settings.",
        "fields": [TITLE, items("steps", "Steps", "Step", [text("title", "Title", 50, required=True), text("text", "Text", 200)], 5)],
    },
    "visit": {
        "label": "Visit and contact",
        "description": "Address, hours and contact details come from Settings.",
        "fields": [TITLE, TEXT, image("image", "Picture")],
    },
    "newsletter": {
        "label": "Newsletter signup",
        "description": "Collects email addresses.",
        "fields": [TITLE, TEXT, text("button_label", "Button", 24)],
    },
}


def clean_content(kind, content):
    spec = SECTION_TYPES.get(kind)
    if not spec:
        raise serializers.ValidationError({"kind": "Unknown section."})
    if not isinstance(content, dict):
        raise serializers.ValidationError({"content": "The section could not be read."})
    known = set(MediaAsset.objects.filter(pk__in=image_ids(content)).values_list("pk", flat=True))
    clean, errors = _clean_fields(spec["fields"], content, known)
    if errors:
        raise serializers.ValidationError({"content": errors})
    return clean


def _clean_fields(fields, data, known):
    clean, errors = {}, {}
    for spec in fields:
        name, value = spec["name"], data.get(spec["name"])
        try:
            clean[name] = _clean_value(spec, value, known)
        except serializers.ValidationError as exc:
            errors[name] = exc.detail
    return clean, errors


def _clean_value(spec, value, known):
    kind = spec["type"]
    if kind == "image":
        pk = value.get("id") if isinstance(value, dict) else value
        if pk in (None, ""):
            return None
        if pk not in known:
            raise serializers.ValidationError("That picture is no longer in the library.")
        return pk
    if kind == "switch":
        if value in (None, ""):
            return spec["default"]
        if not isinstance(value, bool):
            raise serializers.ValidationError("Turn this on or off.")
        return value
    if kind == "number":
        if value in (None, ""):
            return spec["default"]
        try:
            value = int(value)
        except (TypeError, ValueError) as exc:
            raise serializers.ValidationError("Enter a number.") from exc
        if not spec["min"] <= value <= spec["max"]:
            raise serializers.ValidationError(f"Between {spec['min']} and {spec['max']}.")
        return value
    if kind == "list":
        rows = value or []
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise serializers.ValidationError("The list could not be read.")
        if len(rows) > spec["max"]:
            raise serializers.ValidationError(f"No more than {spec['max']}.")
        cleaned, errors = [], {}
        for index, row in enumerate(rows):
            tidy, wrong = _clean_fields(spec["fields"], row, known)
            cleaned.append(tidy)
            if wrong:
                errors[str(index)] = wrong
        if errors:
            raise serializers.ValidationError(errors)
        return cleaned
    value = "" if value is None else str(value).strip()
    if spec.get("required") and not value:
        raise serializers.ValidationError("Fill this in.")
    if len(value) > spec.get("max", 200):
        raise serializers.ValidationError(f"Keep it under {spec['max']} characters.")
    return validate_link(value) if kind == "link" else value


IMAGE_KEYS = {"image", "burger", "detail_image"}


def image_ids(content):
    """Every asset id mentioned in a section, at any depth."""
    found = set()
    for key, value in content.items():
        if key in IMAGE_KEYS:
            pk = value.get("id") if isinstance(value, dict) else value
            if isinstance(pk, int):
                found.add(pk)
        elif isinstance(value, list):
            for row in value:
                if isinstance(row, dict):
                    found |= image_ids(row)
    return found


def with_pictures(content, pictures):
    """Swaps asset ids for full picture data."""
    out = {}
    for key, value in content.items():
        if key in IMAGE_KEYS:
            out[key] = pictures.get(value)
        elif isinstance(value, list):
            out[key] = [with_pictures(row, pictures) for row in value]
        else:
            out[key] = value
    return out
