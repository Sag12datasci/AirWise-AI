from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    field: str | None = None
    reason: str


class ErrorBody(BaseModel):
    code: str
    message: str
    details: list[ErrorDetail] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    error: ErrorBody


class DemoMetadata(BaseModel):
    is_demo: bool = True
    data_mode: Literal["demonstration"] = "demonstration"
    aqi_standard: Literal["India CPCB"] = "India CPCB"
    disclaimer: str = (
        "Demonstration values only. Not live monitoring measurements."
    )


DataMode = Literal[
    "live",
    "estimated",
    "forecast",
    "stale",
    "demonstration",
    "unavailable",
]

DataType = Literal[
    "measured_observation",
    "model_estimate",
    "model_forecast",
    "model_grid",
    "measured_station",
    "reference_metadata",
    "demonstration",
    "unavailable",
]

FreshnessStatus = Literal["fresh", "stale", "fallback", "unavailable"]


class EnvironmentMetadata(BaseModel):
    is_demo: bool = False
    is_live: bool = False
    is_estimated: bool = False
    is_stale: bool = False
    data_mode: DataMode
    data_type: DataType
    freshness: FreshnessStatus
    source: str
    attribution: str | None = None
    aqi_standard: Literal["India CPCB"] = "India CPCB"
    aqi_calculation_note: str | None = None
    averaging_window: str | None = None
    observed_at: datetime | None = None
    retrieved_at: datetime
    cache_expires_at: datetime | None = None
    cache_hit: bool = False
    disclaimer: str
