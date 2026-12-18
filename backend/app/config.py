from functools import lru_cache
import ssl
from typing import List
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_async_database_url(raw_url: str) -> tuple[str, str]:
    """Normalize postgres:// / postgresql:// URLs for SQLAlchemy + asyncpg and return (url, ssl_mode)."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parsed = urlparse(url)
    query = parse_qs(parsed.query, keep_blank_values=True)
    ssl_mode = "disable"

    if "sslmode" in query:
        mode = (query.pop("sslmode")[0] or "").lower()
        if mode in {"require", "verify-ca", "verify-full"}:
            ssl_mode = mode
    if "ssl" in query:
        val = (query.pop("ssl")[0] or "").lower()
        if val in {"true", "1", "require"} and ssl_mode == "disable":
            ssl_mode = "require"

    new_query = urlencode(query, doseq=True)
    clean_url = urlunparse(parsed._replace(query=new_query))
    return clean_url, ssl_mode


def build_db_ssl_context(database_url: str, ssl_root_cert: str = "") -> ssl.SSLContext | None:
    """Build an SSLContext respecting sslmode=verify-full/verify-ca/require and optional CA file."""
    _, ssl_mode = normalize_async_database_url(database_url)
    if ssl_mode == "disable":
        return None
    cafile = ssl_root_cert.strip() or None
    ctx = ssl.create_default_context(cafile=cafile)
    if ssl_mode == "verify-full":
        ctx.check_hostname = True
        ctx.verify_mode = ssl.CERT_REQUIRED
    elif ssl_mode == "verify-ca" or cafile:
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_REQUIRED
    else:
        # Libpq sslmode=require without CA file encrypts transport without CA pinning
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    return ctx


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SmartHire API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    frontend_url: str = "http://localhost:5173"
    cors_origins: List[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    database_url: str = "postgresql+asyncpg://smarthire:smarthire_dev@localhost:5433/smarthire"
    database_ssl_root_cert: str = ""

    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str = "redis://localhost:6379/1"
    celery_result_backend: str = "redis://localhost:6379/2"

    jwt_secret_key: str = "dev-insecure-secret-change-in-env"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 1440
    session_cookie_name: str = "smarthire_session"
    oauth_state_cookie_name: str = "smarthire_oauth_state"
    gmail_oauth_state_cookie_name: str = "smarthire_gmail_oauth_state"

    token_encryption_key: str = ""

    google_client_id: str = ""
    google_client_secret: str = ""
    google_auth_redirect_uri: str = "http://localhost:8000/api/v1/auth/google/callback"
    gmail_redirect_uri: str = "http://localhost:8000/api/gmail/callback"
    google_redirect_uri: str = "http://localhost:8000/api/gmail/callback"

    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-20b"
    groq_fallback_model: str = "openai/gpt-oss-20b"
    ai_confidence_threshold: float = 0.80
    groq_rpm_limit: int = 25
    groq_tpm_limit: int = 7000
    groq_daily_call_limit: int = 90
    groq_daily_token_limit: int = 250000
    groq_max_email_chars: int = 1200
    groq_batch_size: int = 5
    groq_max_concurrency: int = 1
    groq_live_priority_reserve_requests: int = 10

    @field_validator(
        "database_url",
        "database_ssl_root_cert",
        "redis_url",
        "celery_broker_url",
        "celery_result_backend",
        "google_client_id",
        "google_client_secret",
        "google_auth_redirect_uri",
        "gmail_redirect_uri",
        "google_redirect_uri",
        "groq_api_key",
        "groq_model",
        "groq_fallback_model",
        mode="before",
    )
    @classmethod
    def _strip_env_strings(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


@lru_cache
def get_settings() -> Settings:
    return Settings()
