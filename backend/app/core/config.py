from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./dev.db"
    cors_origins: str = "http://localhost:5173"
    google_client_id: str = ""
    admin_emails: str = ""
    secret_key: str = "change-me"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    environment: Literal["development", "production"] = "development"
    # True only when exactly one trusted reverse proxy (nginx) sits in front and appends X-Forwarded-For
    trust_proxy: bool = False
    # How many trusted proxies append to X-Forwarded-For (nginx alone: 1; Vercel in front of Render: usually 2).
    trust_proxy_hops: int = 1
    # Temporary: log the raw X-Forwarded-For so the right hop count can be read from the host's logs.
    debug_client_ip: bool = False
    session_hours: int = 12
    # Where visitors open the site (no trailing slash): used in link previews.
    public_site_url: str = "http://localhost:5173"
    # Path of the built frontend/dist/index.html, which link previews are cut from.
    frontend_index: str = ""
    # Contact form emails over SMTP (for Gmail: smtp.gmail.com, port 587 and an App Password).
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    mail_from: str = ""
    mail_from_name: str = "JIVE Experiences"
    # Who receives them. Empty: the first address in ADMIN_EMAILS.
    contact_to_email: str = ""
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    @property
    def sqlalchemy_url(self) -> str:
        """Normalise Neon/Heroku style URLs to the psycopg3 driver."""
        url = self.database_url
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @property
    def contact_recipient(self) -> str:
        first_admin = self.admin_emails.split(",")[0].strip()
        return self.contact_to_email.strip() or first_admin

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    def production_problems(self) -> list[str]:
        """Unsafe settings for a production deployment (empty list = OK)."""
        p: list[str] = []
        if self.secret_key == "change-me" or len(self.secret_key) < 32:
            p.append("SECRET_KEY must be a random string of at least 32 characters")
        if not self.google_client_id:
            p.append("GOOGLE_CLIENT_ID is not set")
        if not self.admin_email_set:
            p.append("ADMIN_EMAILS is empty (nobody could sign in)")
        if not self.cookie_secure:
            p.append("COOKIE_SECURE must be true (HTTPS)")
        if self.sqlalchemy_url.startswith("sqlite"):
            p.append("DATABASE_URL must be PostgreSQL, not SQLite")
        if not self.public_site_url.startswith("https://"):
            p.append("PUBLIC_SITE_URL must be the https:// address of the site (link previews use it)")
        if not self.frontend_index:
            p.append("FRONTEND_INDEX must be the path of the built frontend/dist/index.html, or the https:// address of the live site (link previews)")
        for o in self.cors_origin_list:
            if o == "*" or not o.startswith("https://"):
                p.append(f"CORS_ORIGINS entry {o!r} must be an https:// origin (no wildcard)")
        return p

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
