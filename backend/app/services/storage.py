import cloudinary
import cloudinary.uploader

from app.core.config import settings

MAX_BYTES = 5 * 1024 * 1024
# magic-byte signatures -> content type (never trust the client-provided type)
_SIGNATURES = [(b"\xff\xd8\xff", "jpeg"), (b"\x89PNG\r\n\x1a\n", "png")]


def detect_image_type(data: bytes) -> str | None:
    for sig, kind in _SIGNATURES:
        if data.startswith(sig):
            return kind
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def upload_image(data: bytes) -> str:
    cloudinary.config(
        cloud_name=settings.cloudinary_cloud_name,
        api_key=settings.cloudinary_api_key,
        api_secret=settings.cloudinary_api_secret,
        secure=True,
    )
    result = cloudinary.uploader.upload(data, folder="events", resource_type="image")
    return result["secure_url"]
