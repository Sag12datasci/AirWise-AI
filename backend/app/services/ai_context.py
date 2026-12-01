from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.schemas.assistant import (
    BestWindowSummary,
    EnvironmentalContextSummary,
    PollutantContextItem,
    WeatherContextSummary,
)
from app.schemas.environment import (
    AQIForecastResponse,
    CurrentAQIResponse,
    CurrentWeatherResponse,
    HourlyForecastPoint,
)
from app.services.environment_service import EnvironmentService

# Exact illustrative emission factors mirrored from frontend/src/data/ecoData.js
# Unit: kg CO2e per passenger-kilometre
ECO_TRANSPORT_FACTORS: tuple[dict[str, Any], ...] = (
    {"id": "walking", "name": "Walking", "kg_co2e_per_km": 0.0},
    {"id": "cycling", "name": "Cycling", "kg_co2e_per_km": 0.0},
    {"id": "metro", "name": "Metro", "kg_co2e_per_km": 0.035},
    {"id": "bus", "name": "Public Bus", "kg_co2e_per_km": 0.065},
    {"id": "electric-car", "name": "Electric Car", "kg_co2e_per_km": 0.09},
    {"id": "motorcycle", "name": "Motorcycle", "kg_co2e_per_km": 0.11},
    {"id": "car", "name": "Petrol Car", "kg_co2e_per_km": 0.18},
)


@dataclass(frozen=True)
class EnvironmentalContextData:
    city_id: str
    summary: EnvironmentalContextSummary
    aqi: CurrentAQIResponse
    forecast: AQIForecastResponse
    weather: CurrentWeatherResponse
    prompt_context_text: str


def _resolve_tz(tz_name: str, utc_offset_seconds: int) -> Any:
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(seconds=utc_offset_seconds))


def _format_local_dt(dt: datetime | None, tz: Any) -> str:
    if dt is None:
        return "Unavailable"
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    return aware.astimezone(tz).strftime("%Y-%m-%d %H:%M %Z")


def _point_local_dt(point: HourlyForecastPoint, tz: Any) -> datetime | None:
    if point.timestamp is None:
        return None
    aware = (
        point.timestamp
        if point.timestamp.tzinfo is not None
        else point.timestamp.replace(tzinfo=UTC)
    )
    return aware.astimezone(tz)


def _format_point_time(point: HourlyForecastPoint, tz: Any) -> str:
    local_dt = _point_local_dt(point, tz)
    if local_dt is not None:
        return local_dt.strftime("%Y-%m-%d %I:%M %p").replace(" 0", " ")
    if point.date:
        return f"{point.date} {point.time}"
    return point.time


def _compute_tomorrow_morning_window(
    hourly: list[HourlyForecastPoint],
    tz: Any,
    tomorrow_date_str: str,
) -> str | None:
    morning_points = []
    for pt in hourly:
        if pt.aqi is None:
            continue
        local_dt = _point_local_dt(pt, tz)
        if local_dt is not None:
            if local_dt.strftime("%Y-%m-%d") == tomorrow_date_str and 5 <= local_dt.hour <= 10:
                morning_points.append(pt)
        elif pt.date == tomorrow_date_str:
            try:
                hr = int(pt.time.split(":")[0])
            except ValueError:
                hr = -1
            if 5 <= hr <= 10:
                morning_points.append(pt)

    if not morning_points:
        return None

    best_win = compute_best_activity_window(morning_points, tz, window_size=min(3, len(morning_points)))
    if best_win is None:
        return None
    elevated_note = "; still elevated — do not describe as clean" if best_win.average_aqi > 200 else ""
    return (
        f"Tomorrow Morning ({tomorrow_date_str}, 05:00-10:00) Best Window: "
        f"{best_win.range_label} (avg AQI {best_win.average_aqi}, range {best_win.min_aqi}-{best_win.max_aqi}{elevated_note})"
    )


def compute_best_activity_window(
    hourly: list[HourlyForecastPoint],
    tz: Any,
    window_size: int = 3,
) -> BestWindowSummary | None:
    """Identify the lowest-predicted-AQI rolling window from backend forecast points."""
    if len(hourly) < window_size:
        return None

    best_avg = float("inf")
    best_slice: list[HourlyForecastPoint] | None = None

    for idx in range(len(hourly) - window_size + 1):
        segment = hourly[idx : idx + window_size]
        if any(item.aqi is None for item in segment):
            continue
        avg = sum(int(item.aqi) for item in segment if item.aqi is not None) / window_size
        if avg < best_avg:
            best_avg = avg
            best_slice = segment

    if not best_slice:
        return None

    first, last = best_slice[0], best_slice[-1]
    start_label = _format_point_time(first, tz)
    end_label = _format_point_time(last, tz)
    aqis = [int(item.aqi) for item in best_slice if item.aqi is not None]

    return BestWindowSummary(
        range_label=f"{start_label} to {end_label}",
        start_time=first.time,
        end_time=last.time,
        average_aqi=round(best_avg),
        min_aqi=min(aqis),
        max_aqi=max(aqis),
        sample_hours=len(best_slice),
    )


class EnvironmentalContextEngine:
    """Retrieves authoritative city environmental context from EnvironmentService."""

    def __init__(self, environment_service: EnvironmentService) -> None:
        self.environment_service = environment_service

    async def build_context(
        self,
        city: str,
        *,
        include_eco_reference: bool = True,
    ) -> EnvironmentalContextData:
        aqi_resp, forecast_resp, weather_resp = await asyncio.gather(
            self.environment_service.get_current_aqi(city),
            self.environment_service.get_aqi_forecast(city, hours=24),
            self.environment_service.get_current_weather(city),
        )

        tz_name = forecast_resp.timezone or "Asia/Kolkata"
        tz = _resolve_tz(tz_name, forecast_resp.utc_offset_seconds)
        best_window = compute_best_activity_window(forecast_resp.hourly, tz, window_size=3)

        weather_summary = WeatherContextSummary(
            temperature_c=weather_resp.temperature_c,
            humidity_percent=weather_resp.humidity_percent,
            wind_speed_kmh=weather_resp.wind_speed_kmh,
            uv_index=weather_resp.uv_index,
            condition=weather_resp.condition,
            data_mode=weather_resp.metadata.data_mode,
            freshness=weather_resp.metadata.freshness,
            source=weather_resp.metadata.source,
            observed_at=weather_resp.observed_at,
        )

        available_pollutants = [p for p in aqi_resp.pollutants if p.value is not None]
        forecast_available = any(pt.aqi is not None for pt in forecast_resp.hourly)
        pollutant_items = [
            PollutantContextItem(
                name=p.name,
                value=p.value,
                unit=p.unit,
                sub_index=p.sub_index,
                averaging_period=p.averaging_period,
            )
            for p in aqi_resp.pollutants
        ]
        summary = EnvironmentalContextSummary(
            city=aqi_resp.city,
            country=aqi_resp.country,
            timezone=tz_name,
            aqi=aqi_resp.aqi,
            aqi_available=aqi_resp.aqi_available,
            aqi_status=aqi_resp.status,
            dominant_pollutant=aqi_resp.dominant_pollutant,
            data_mode=aqi_resp.metadata.data_mode,
            data_type=aqi_resp.metadata.data_type,
            freshness=aqi_resp.metadata.freshness,
            source=aqi_resp.metadata.source,
            attribution=aqi_resp.metadata.attribution,
            observed_at=aqi_resp.observed_at,
            retrieved_at=aqi_resp.metadata.retrieved_at,
            is_demo=aqi_resp.metadata.is_demo,
            is_estimated=aqi_resp.metadata.is_estimated,
            is_stale=aqi_resp.metadata.is_stale,
            pollutants_count=len(available_pollutants),
            pollutants=pollutant_items,
            forecast_available=forecast_available,
            best_window=best_window,
            weather=weather_summary,
        )

        prompt_context_text = self._serialize_prompt_context(
            summary=summary,
            aqi_resp=aqi_resp,
            forecast_resp=forecast_resp,
            weather_resp=weather_resp,
            best_window=best_window,
            tz=tz,
            include_eco_reference=include_eco_reference,
        )

        return EnvironmentalContextData(
            city_id=aqi_resp.city.lower(),
            summary=summary,
            aqi=aqi_resp,
            forecast=forecast_resp,
            weather=weather_resp,
            prompt_context_text=prompt_context_text,
        )

    @staticmethod
    def _serialize_prompt_context(
        *,
        summary: EnvironmentalContextSummary,
        aqi_resp: CurrentAQIResponse,
        forecast_resp: AQIForecastResponse,
        weather_resp: CurrentWeatherResponse,
        best_window: BestWindowSummary | None,
        tz: Any,
        include_eco_reference: bool,
    ) -> str:
        now_dt = datetime.now(UTC).astimezone(tz)
        now_local = now_dt.strftime("%A, %Y-%m-%d %H:%M %Z")
        today_str = now_dt.strftime("%Y-%m-%d")
        tomorrow_dt = now_dt + timedelta(days=1)
        tomorrow_str = tomorrow_dt.strftime("%Y-%m-%d")
        tomorrow_label = tomorrow_dt.strftime("%A, %Y-%m-%d")

        if summary.is_demo:
            basis_label = "DEMONSTRATION SAMPLE (NOT LIVE MEASUREMENTS)"
        elif summary.is_stale:
            basis_label = "STALE CACHED DATA (upstream refresh unavailable)"
        elif summary.data_type == "measured_station":
            basis_label = "MEASURED GROUND STATION DATA (India CPCB)"
        elif summary.data_mode == "unavailable":
            basis_label = "UNAVAILABLE (do not fabricate values)"
        else:
            basis_label = "MODEL-BASED ESTIMATE (Open-Meteo CAMS, not a physical CPCB station)"

        lines = [
            f"City: {summary.city}, {summary.country} | Timezone: {summary.timezone}",
            f"Current City-Local Date & Time: {now_local} | Today Date: {today_str} | Tomorrow Date: {tomorrow_label}",
            f"AQI Status Basis: {basis_label}",
            f"AQI Source: {summary.source} | Measurement Type: {summary.data_type} | Freshness: {summary.freshness} | Data Observation Timestamp: {_format_local_dt(summary.observed_at, tz)} | Retrieved At (Server Clock): {_format_local_dt(summary.retrieved_at, tz)}",
        ]

        if aqi_resp.aqi_available and aqi_resp.aqi is not None:
            lines.append(
                f"Current India CPCB AQI: {aqi_resp.aqi} ({aqi_resp.status}) | Dominant Pollutant: {aqi_resp.dominant_pollutant or 'Unavailable'}"
            )
        else:
            lines.append(
                f"Current India CPCB AQI: Unavailable ({aqi_resp.description})"
            )

        pollutant_parts = []
        for p in aqi_resp.pollutants:
            if p.value is not None:
                sub = f", sub-index {p.sub_index}" if p.sub_index is not None else ""
                avg = f", {p.averaging_period}" if p.averaging_period else ""
                pollutant_parts.append(f"{p.name}={p.value} {p.unit}{avg}{sub}")
            else:
                pollutant_parts.append(f"{p.name}=Unavailable")
        lines.append("Pollutants: " + "; ".join(pollutant_parts))

        w_parts = [
            f"Condition={weather_resp.condition}",
            f"Temp={weather_resp.temperature_c}°C"
            if weather_resp.temperature_c is not None
            else "Temp=Unavailable",
            f"Humidity={weather_resp.humidity_percent}%"
            if weather_resp.humidity_percent is not None
            else "Humidity=Unavailable",
            f"Wind={weather_resp.wind_speed_kmh} km/h"
            if weather_resp.wind_speed_kmh is not None
            else "Wind=Unavailable",
            f"UV={weather_resp.uv_index}"
            if weather_resp.uv_index is not None
            else "UV=Unavailable",
        ]
        lines.append(
            f"Weather ({weather_resp.metadata.data_mode}, {weather_resp.metadata.source}, "
            f"Weather Timestamp: {_format_local_dt(weather_resp.observed_at, tz)}): "
            + ", ".join(w_parts)
        )

        if best_window is not None:
            lines.append(
                f"Lowest Predicted 24-Hr AQI Window (3-hr avg): {best_window.range_label} "
                f"(avg AQI {best_window.average_aqi}, range {best_window.min_aqi}-{best_window.max_aqi})"
            )
        else:
            lines.append(
                "Lowest Predicted 24-Hr AQI Window: Unavailable (forecast unavailable; do not invent cleaner hours)"
            )

        tomorrow_morning = _compute_tomorrow_morning_window(
            forecast_resp.hourly, tz, tomorrow_str
        )
        if tomorrow_morning:
            lines.append(tomorrow_morning)

        valid_hourly = [pt for pt in forecast_resp.hourly if pt.aqi is not None]
        if valid_hourly:
            hourly_compact = ", ".join(
                f"{_format_point_time(pt, tz)}: {pt.aqi} ({pt.status})"
                for pt in valid_hourly[:24]
            )
            lines.append(
                f"Hourly Future Forecast ({forecast_resp.metadata.data_mode}, {len(valid_hourly[:24])} hrs): {hourly_compact}"
            )
        else:
            lines.append("Hourly Future Forecast: Unavailable")

        if forecast_resp.daily:
            daily_compact = ", ".join(
                f"{d.day} ({d.date}): AQI {d.aqi if d.aqi is not None else 'N/A'} ({d.status}, dom {d.dominant_pollutant or 'N/A'})"
                for d in forecast_resp.daily[:5]
            )
            lines.append(f"5-Day Outlook ({forecast_resp.metadata.data_mode}): {daily_compact}")
        else:
            lines.append("5-Day Outlook: Unavailable")

        lines.append(
            "Indoor Air App Data Note: Any indoor room AQI/CO2/TVOC figures shown on the AirWise Indoor Air page are simulated demonstration figures, NOT real home sensor readings. HEPA purifiers filter particulate matter (PM2.5/PM10) and do NOT remove CO2; fresh air ventilation is needed to dilute CO2."
        )

        if include_eco_reference:
            factors = ", ".join(
                f"{item['name']}={item['kg_co2e_per_km']} kg CO2e/pkm"
                for item in ECO_TRANSPORT_FACTORS
            )
            lines.append(
                f"Eco Impact Illustrative Transport Emission Factors (kg CO2e per passenger-km, Petrol Car baseline 0.18): {factors}"
            )

        return "\n".join(lines)
