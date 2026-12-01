from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import EnvironmentMetadata


class LocationItem(BaseModel):
    id: str
    name: str
    country: str
    state: str | None = None
    latitude: float
    longitude: float
    timezone: str | None = None
    elevation: float | None = None
    is_demo: bool = False
    source: str = "Catalog"


class LocationsResponse(BaseModel):
    locations: list[LocationItem]
    total: int
    metadata: EnvironmentMetadata


class PollutantReading(BaseModel):
    name: str
    value: float | None = Field(default=None, ge=0)
    unit: str
    averaging_period: str | None = None
    sub_index: int | None = Field(default=None, ge=0, le=500)


class CurrentAQIResponse(BaseModel):
    city: str
    country: str
    latitude: float
    longitude: float
    aqi: int | None = Field(default=None, ge=0, le=500)
    aqi_available: bool = True
    status: str
    color: str
    dominant_pollutant: str | None = None
    description: str
    pollutants: list[PollutantReading]
    sub_indices: dict[str, int] = Field(default_factory=dict)
    available_pollutant_count: int = 0
    observed_at: datetime | None = None
    metadata: EnvironmentMetadata


class HourlyForecastPoint(BaseModel):
    time: str
    date: str | None = None
    timestamp: datetime | None = None
    aqi: int | None = Field(default=None, ge=0, le=500)
    status: str
    color: str
    pm2_5: float | None = None
    pm10: float | None = None


class DailyForecastPoint(BaseModel):
    day: str
    date: str
    aqi: int | None = Field(default=None, ge=0, le=500)
    status: str
    color: str
    dominant_pollutant: str | None = None


class AQIForecastResponse(BaseModel):
    city: str
    country: str
    timezone: str = "Asia/Kolkata"
    utc_offset_seconds: int = 19800
    hours_requested: int
    hourly: list[HourlyForecastPoint]
    daily: list[DailyForecastPoint] = Field(default_factory=list)
    generated_at: datetime
    metadata: EnvironmentMetadata


class CurrentWeatherResponse(BaseModel):
    city: str
    country: str
    temperature_c: float | None = None
    humidity_percent: int | None = Field(default=None, ge=0, le=100)
    wind_speed_kmh: float | None = Field(default=None, ge=0)
    uv_index: float | None = Field(default=None, ge=0)
    weather_code: int | None = None
    condition: str
    observed_at: datetime | None = None
    metadata: EnvironmentMetadata


class MapPointItem(BaseModel):
    id: str
    name: str
    point_type: Literal["measured_station", "model_grid"]
    latitude: float
    longitude: float
    aqi: int | None = Field(default=None, ge=0, le=500)
    aqi_available: bool = True
    status: str
    color: str
    pm25: float | None = None
    pm10: float | None = None
    dominant_pollutant: str | None = None
    source: str
    observed_at: datetime | None = None


class AQIMapResponse(BaseModel):
    city: str
    country: str
    center: list[float]
    zoom: int
    points: list[MapPointItem]
    total: int
    metadata: EnvironmentMetadata
