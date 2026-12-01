from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import DataMode, DataType, FreshnessStatus

SAFE_CONVERSATION_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class ChatHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=1500)

    @field_validator("content")
    @classmethod
    def strip_turn_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Conversation turn content cannot be blank.")
        return cleaned


class AssistantChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    city: str = Field(default="Kolkata", min_length=1, max_length=80)
    preferences_consent: bool = False
    sensitivity: Literal["general", "moderate", "high"] = "general"
    outdoor_activity: Literal["low", "moderate", "high"] = "moderate"
    sensitive_group: bool = False
    planned_activity: str | None = Field(default=None, max_length=120)
    planned_time: str | None = Field(default=None, max_length=40)
    language: Literal["auto", "en", "bn", "hi"] = "auto"
    temperature_unit: Literal["celsius", "fahrenheit"] = "celsius"
    conversation_id: str | None = Field(default=None, max_length=64)
    history: list[ChatHistoryTurn] = Field(default_factory=list, max_length=12)

    @field_validator("message", "city")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank or whitespace only.")
        return cleaned

    @field_validator("planned_activity", "planned_time")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("conversation_id")
    @classmethod
    def validate_conversation_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if not SAFE_CONVERSATION_ID_PATTERN.match(cleaned):
            raise ValueError("conversation_id contains unsupported characters.")
        return cleaned


class BestWindowSummary(BaseModel):
    range_label: str
    start_time: str | None = None
    end_time: str | None = None
    average_aqi: int
    min_aqi: int
    max_aqi: int
    sample_hours: int


class PollutantContextItem(BaseModel):
    name: str
    value: float | None = None
    unit: str
    sub_index: int | None = None
    averaging_period: str | None = None


class WeatherContextSummary(BaseModel):
    temperature_c: float | None = None
    humidity_percent: int | None = None
    wind_speed_kmh: float | None = None
    uv_index: float | None = None
    condition: str = "Unavailable"
    data_mode: DataMode
    freshness: FreshnessStatus
    source: str
    observed_at: datetime | None = None


class EnvironmentalContextSummary(BaseModel):
    city: str
    country: str
    timezone: str
    aqi: int | None = None
    aqi_available: bool = False
    aqi_status: str = "Unavailable"
    dominant_pollutant: str | None = None
    data_mode: DataMode
    data_type: DataType
    freshness: FreshnessStatus
    source: str
    attribution: str | None = None
    observed_at: datetime | None = None
    retrieved_at: datetime
    is_demo: bool = False
    is_estimated: bool = False
    is_stale: bool = False
    pollutants_count: int = 0
    pollutants: list[PollutantContextItem] = Field(default_factory=list)
    forecast_available: bool = False
    best_window: BestWindowSummary | None = None
    weather: WeatherContextSummary | None = None


class AssistantChatResponse(BaseModel):
    reply: str
    city: str
    provider: str
    model: str | None = None
    is_demo: bool = False
    is_generative: bool = False
    is_fallback: bool = True
    mode: Literal["gemini-generative", "rule-based-fallback"] = "rule-based-fallback"
    fallback_reason: str | None = None
    context_summary: EnvironmentalContextSummary
    data_source: str
    data_timestamp: datetime | None = None
    data_freshness: FreshnessStatus
    preferences_shared: bool = False
    safety_notes: list[str] = Field(default_factory=list)
    disclaimer: str
    timestamp: datetime


class AssistantInsightResponse(BaseModel):
    city: str
    country: str
    timezone: str
    title: str = "Today's Air Quality Insight"
    insight: str
    recommendations: list[str] = Field(default_factory=list)
    provider: str
    model: str | None = None
    is_generative: bool = False
    is_fallback: bool = True
    mode: Literal["gemini-generative", "rule-based-fallback"] = "rule-based-fallback"
    fallback_reason: str | None = None
    cached: bool = False
    cache_expires_at: datetime | None = None
    data_source: str
    data_timestamp: datetime | None = None
    data_freshness: FreshnessStatus
    data_mode: DataMode
    context_summary: EnvironmentalContextSummary
    disclaimer: str
    generated_at: datetime
