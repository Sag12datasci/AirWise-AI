from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class IntegrationStatus(BaseModel):
    aqi_provider: str = "open-meteo-air-quality"
    weather_provider: str = "open-meteo-weather"
    geocoding_provider: str = "open-meteo-geocoding"
    ai_provider: str = "rule-based-fallback"
    ai_configured: bool = False
    ai_available: bool = False
    ai_mode: Literal["generative", "fallback"] = "fallback"
    ai_model: str | None = None
    ai_status_reason: str | None = None


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    readiness: Literal["ready"] = "ready"
    service: str
    version: str
    environment: str
    timestamp: datetime
    is_demo_mode: bool = False
    integrations: IntegrationStatus
