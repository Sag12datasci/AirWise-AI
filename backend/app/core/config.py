from functools import lru_cache
from pathlib import Path
import re
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ENV_FILE = str(Path(__file__).resolve().parents[2] / ".env")
SAFE_GEMINI_MODEL_PATTERN = re.compile(r"^[A-Za-z0-9._:/-]{2,100}$")
DEFAULT_DEV_CORS_ORIGINS = (
    "http://localhost:5173,"
    "http://127.0.0.1:5173,"
    "http://localhost:4173,"
    "http://127.0.0.1:4173"
)

ALLOWED_PROVIDER_HOSTS: frozenset[str] = frozenset(
    {
        "air-quality-api.open-meteo.com",
        "api.open-meteo.com",
        "geocoding-api.open-meteo.com",
        "api.data.gov.in",
    }
)


def _validate_provider_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_PROVIDER_HOSTS:
        raise ValueError(
            f"Provider URL host '{parsed.hostname}' is not in the allowlisted HTTPS providers."
        )
    return url.strip().rstrip("/")


def _validate_cors_origin_csv(value: str, env_var_name: str) -> str:
    origins = [item.strip() for item in value.split(",") if item.strip()]
    if not origins:
        raise ValueError(f"{env_var_name} must contain at least one origin.")
    if "*" in origins:
        raise ValueError("Wildcard '*' CORS origin is not permitted.")
    for origin in origins:
        parsed = urlparse(origin)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError(f"Invalid CORS origin '{origin}'.")
    return ",".join(origins)


class Settings(BaseSettings):
    """Centralized server-side configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", BACKEND_ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "AirWise AI API"
    app_version: str = "1.0.0"
    app_env: Literal["development", "test", "production"] = "development"
    app_debug: bool = False
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    cors_origins: str = DEFAULT_DEV_CORS_ORIGINS
    production_cors_origins: str | None = None
    max_request_body_bytes: int = Field(default=65536, ge=1024, le=1048576)

    # Provider reliability and caching settings
    enable_live_providers: bool = True
    enable_demo_fallback: bool = True
    env_cache_ttl_seconds: int = Field(default=600, ge=30, le=86400)
    env_stale_ttl_seconds: int = Field(default=3600, ge=60, le=604800)
    geocode_cache_ttl_seconds: int = Field(default=86400, ge=300, le=604800)
    provider_timeout_seconds: float = Field(default=8.0, ge=1.0, le=30.0)
    provider_max_retries: int = Field(default=2, ge=0, le=5)
    provider_retry_backoff_seconds: float = Field(default=0.4, ge=0.05, le=5.0)
    env_rate_limit_max_requests: int = Field(default=60, ge=1, le=1000)
    env_rate_limit_window_seconds: int = Field(default=60, ge=10, le=3600)
    invalid_rate_limit_max_requests: int = Field(default=15, ge=1, le=500)

    # Gemini AI integration & reliability budgets (never exposed to clients)
    enable_ai_assistant: bool = True
    gemini_model: str = Field(default="gemini-3.5-flash-lite", min_length=2, max_length=100)
    gemini_timeout_seconds: float = Field(default=15.0, ge=1.0, le=60.0)
    gemini_max_retries: int = Field(default=1, ge=0, le=3)
    gemini_retry_backoff_seconds: float = Field(default=0.5, ge=0.05, le=5.0)
    gemini_temperature: float = Field(default=0.35, ge=0.0, le=1.0)
    gemini_max_output_tokens_chat: int = Field(default=1000, ge=64, le=2048)
    gemini_max_output_tokens_insight: int = Field(default=240, ge=50, le=512)
    ai_insight_cache_ttl_seconds: int = Field(default=900, ge=30, le=86400)
    ai_rate_limit_max_requests: int = Field(default=20, ge=1, le=500)
    ai_rate_limit_window_seconds: int = Field(default=60, ge=10, le=3600)
    ai_max_concurrent_requests: int = Field(default=5, ge=1, le=50)
    ai_max_history_turns: int = Field(default=8, ge=0, le=20)
    ai_max_input_chars: int = Field(default=6000, ge=500, le=30000)

    # Allowlisted upstream provider endpoints (never user-controlled)
    open_meteo_aqi_base_url: str = "https://air-quality-api.open-meteo.com/v1/air-quality"
    open_meteo_weather_base_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_geocoding_base_url: str = "https://geocoding-api.open-meteo.com/v1/search"
    cpcb_api_base_url: str = (
        "https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69"
    )

    # Kept server-side via SecretStr; never printed or sent to frontend.
    gemini_api_key: SecretStr | None = None
    aqi_api_key: SecretStr | None = None
    weather_api_key: SecretStr | None = None

    @field_validator("gemini_model")
    @classmethod
    def validate_gemini_model(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned.startswith("models/"):
            cleaned = cleaned[len("models/") :]
        if not SAFE_GEMINI_MODEL_PATTERN.match(cleaned):
            raise ValueError("GEMINI_MODEL contains unsupported characters.")
        return cleaned

    @model_validator(mode="after")
    def enforce_environment_safety(self) -> "Settings":
        if self.app_env == "production" and self.app_debug:
            self.app_debug = False
        return self

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @field_validator("cors_origins")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        return _validate_cors_origin_csv(value, "CORS_ORIGINS")

    @field_validator("production_cors_origins")
    @classmethod
    def validate_production_cors_origins(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return _validate_cors_origin_csv(value, "PRODUCTION_CORS_ORIGINS")

    @field_validator(
        "open_meteo_aqi_base_url",
        "open_meteo_weather_base_url",
        "open_meteo_geocoding_base_url",
        "cpcb_api_base_url",
    )
    @classmethod
    def validate_provider_urls(cls, value: str) -> str:
        return _validate_provider_url(value)

    @property
    def cors_origin_list(self) -> list[str]:
        if self.is_production:
            if self.production_cors_origins:
                return [
                    item.strip()
                    for item in self.production_cors_origins.split(",")
                    if item.strip()
                ]
            if self.cors_origins != DEFAULT_DEV_CORS_ORIGINS:
                return [
                    item.strip()
                    for item in self.cors_origins.split(",")
                    if item.strip()
                ]
            return []
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def active_gemini_api_key(self) -> str | None:
        if not self.gemini_api_key:
            return None
        raw = self.gemini_api_key.get_secret_value().strip()
        if not raw or raw == "your_gemini_api_key_here":
            return None
        return raw

    @property
    def active_cpcb_api_key(self) -> str | None:
        if not self.aqi_api_key:
            return None
        raw = self.aqi_api_key.get_secret_value().strip()
        if not raw or raw == "your_aqi_api_key_here":
            return None
        return raw


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
