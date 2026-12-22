from pydantic import BaseModel, field_validator

MAX_HERO_IMAGES = 12


class HeroImages(BaseModel):
    images: list[str] = []

    @field_validator("images")
    @classmethod
    def _clean(cls, value: list[str]) -> list[str]:
        out: list[str] = []
        for raw in value:
            url = raw.strip()
            if not url:
                continue
            if len(url) > 1000 or not url.startswith(("http://", "https://")):
                raise ValueError("Each image must be an http(s) URL of at most 1000 characters")
            if url not in out:
                out.append(url)
        if len(out) > MAX_HERO_IMAGES:
            raise ValueError(f"At most {MAX_HERO_IMAGES} hero images are allowed")
        return out
