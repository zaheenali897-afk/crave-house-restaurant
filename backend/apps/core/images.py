"""Uploaded pictures are checked, stripped of metadata and re-encoded before they are stored."""
import io

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from PIL import Image, ImageOps

from .models import MediaAsset

ALLOWED = {"JPEG", "PNG", "WEBP", "AVIF"}
WIDTHS = (480, 960, 1600)
MASTER_MAX = 2560
BUCKET_FOLDER = "static"  # where the hand-uploaded starter pictures are
MAX_PIXELS = 60_000_000


class BadImage(ValueError):
    pass


def _open(source):
    try:
        probe = Image.open(source)
        if probe.format not in ALLOWED:
            raise BadImage("Use a JPG, PNG, WebP or AVIF picture.")
        if probe.width * probe.height > MAX_PIXELS:
            raise BadImage("That picture has too many pixels. Keep it under 60 megapixels.")
        probe.verify()
        source.seek(0)
        image = Image.open(source)
        image.load()
    except BadImage:
        raise
    except Exception as exc:  # Pillow raises many types for damaged files
        raise BadImage("That file could not be read as a picture.") from exc
    image = ImageOps.exif_transpose(image)
    alpha = image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info
    return image.convert("RGBA" if alpha else "RGB")


def _encode(image, quality):
    out = io.BytesIO()
    image.save(out, "WEBP", quality=quality, method=5, alpha_quality=90)
    return out.getvalue()


def _fit(image, width):
    if image.width <= width:
        return image
    return image.resize((width, round(image.height * width / image.width)), Image.Resampling.LANCZOS)


def starter_asset(source, name, *, title="", alt="", credit=""):
    """Describes a picture whose WebP files are already in the bucket. Returns it unsaved."""
    width, height = _fit(_open(source), MASTER_MAX).size
    variants = [{"w": w, "path": f"{BUCKET_FOLDER}/{name}-{w}.webp"} for w in WIDTHS if w < width]
    return MediaAsset(
        file=f"{BUCKET_FOLDER}/{name}.webp", width=width, height=height, variants=variants, title=title, alt=alt, credit=credit
    )


def starter_files(source, name):
    """Yields (path, bytes) for every WebP file that starter_asset() points to."""
    master = _fit(_open(source), MASTER_MAX)
    yield f"{BUCKET_FOLDER}/{name}.webp", _encode(master, 86)
    for w in WIDTHS:
        if w < master.width:
            yield f"{BUCKET_FOLDER}/{name}-{w}.webp", _encode(_fit(master, w), 80)


def create_asset(upload, *, title="", alt="", credit="", user=None):
    if upload.size > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise BadImage(f"Keep pictures under {settings.MAX_UPLOAD_MB} MB.")
    image = _open(upload)
    asset = MediaAsset(title=title[:160], alt=alt[:220], credit=credit[:220], uploaded_by=user)
    master = _fit(image, MASTER_MAX)
    asset.width, asset.height = master.size
    asset.file.save("image.webp", ContentFile(_encode(master, 86)), save=False)
    stem = asset.file.name.rsplit(".", 1)[0]
    asset.variants = [
        {"w": w, "path": default_storage.save(f"{stem}-{w}.webp", ContentFile(_encode(_fit(image, w), 80)))}
        for w in WIDTHS
        if w < master.width
    ]
    asset.save()
    return asset


def delete_asset_files(asset):
    for path in [asset.file.name, *(v["path"] for v in asset.variants)]:
        default_storage.delete(path)


def asset_data(asset):
    """The shape the frontend's <Picture> component reads."""
    if asset is None:
        return None
    sources = [{"w": v["w"], "url": default_storage.url(v["path"])} for v in asset.variants]
    sources.append({"w": asset.width, "url": asset.file.url})
    return {
        "id": asset.pk,
        "src": asset.file.url,
        "width": asset.width,
        "height": asset.height,
        "alt": asset.alt,
        "sources": sources,
    }
