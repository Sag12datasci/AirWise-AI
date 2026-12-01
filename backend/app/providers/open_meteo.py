from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from app.providers.http_client import ProviderResponseError, ResilientHttpClient
from app.utils.aqi import (
    CPCB_POLLUTANT_SPECS,
    POLLUTANT_ORDER,
    CPCBCalculationResult,
    calculate_cpcb_aqi,
    compute_rolling_window_averages,
    convert_pollutant_to_cpcb_unit,
    describe_wmo_weather_code,
)

OPEN_METEO_ATTRIBUTION = (
    "Air quality & weather model data by Open-Meteo.com (CC BY 4.0) "
    "using Copernicus Atmosphere Monitoring Service (CAMS) and national weather services."
)

OPEN_METEO_FIELD_MAP: dict[str, str] = {
    "PM2.5": "pm2_5",
    "PM10": "pm10",
    "NO2": "nitrogen_dioxide",
    "O3": "ozone",
    "CO": "carbon_monoxide",
    "SO2": "sulphur_dioxide",
}


@dataclass(frozen=True)
class GeocodedLocation:
    name: str
    country: str
    latitude: float
    longitude: float
    elevation: float | None
    timezone: str | None
    admin1: str | None
    source: str


@dataclass(frozen=True)
class ParsedAirQualityData:
    latitude: float
    longitude: float
    timezone: str
    utc_offset_seconds: int
    observed_at: datetime
    concentrations_cpcb: dict[str, float | None]
    instantaneous_cpcb: dict[str, float | None]
    aqi_result: CPCBCalculationResult
    uv_index: float | None
    hourly_forecast: list[dict[str, Any]]
    daily_outlook: list[dict[str, Any]]
    averaging_window: str
    source: str


@dataclass(frozen=True)
class ParsedWeatherData:
    latitude: float
    longitude: float
    observed_at: datetime
    temperature_c: float | None
    humidity_percent: int | None
    wind_speed_kmh: float | None
    uv_index: float | None
    weather_code: int | None
    condition: str
    source: str


def _parse_open_meteo_timestamp(raw_time: str | None, utc_offset_seconds: int) -> datetime:
    if not raw_time or not isinstance(raw_time, str):
        return datetime.now(UTC)
    try:
        parsed = datetime.fromisoformat(raw_time)
    except ValueError as exc:
        raise ProviderResponseError("Invalid timestamp in Open-Meteo response.") from exc
    if parsed.tzinfo is None:
        tz = timezone(timedelta(seconds=utc_offset_seconds))
        parsed = parsed.replace(tzinfo=tz)
    return parsed.astimezone(UTC)


def _safe_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    return num if math.isfinite(num) else None


def _safe_int(value: Any, default: int = 0) -> int:
    if value is None or isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    return int(num) if math.isfinite(num) else default


def _is_valid_coords(lat: float | None, lon: float | None) -> bool:
    return (
        lat is not None
        and lon is not None
        and -90.0 <= lat <= 90.0
        and -180.0 <= lon <= 180.0
    )


def _convert_hourly_series(
    hourly_block: dict[str, Any],
    units_block: dict[str, Any],
) -> dict[str, list[float | None]]:
    series: dict[str, list[float | None]] = {}
    for cpcb_key, om_field in OPEN_METEO_FIELD_MAP.items():
        raw_values = hourly_block.get(om_field)
        source_unit = units_block.get(om_field)
        if not isinstance(raw_values, list):
            series[cpcb_key] = []
            continue
        series[cpcb_key] = [
            convert_pollutant_to_cpcb_unit(cpcb_key, _safe_float(item), source_unit)
            for item in raw_values[:240]
        ]
    return series


def _find_current_hour_index(hourly_times: list[str], current_time_raw: str | None) -> int:
    if not hourly_times:
        return -1
    if not current_time_raw:
        return len(hourly_times) - 1
    try:
        target = datetime.fromisoformat(current_time_raw)
    except ValueError:
        return len(hourly_times) - 1

    best_idx = 0
    for idx, item in enumerate(hourly_times):
        try:
            dt = datetime.fromisoformat(item)
        except ValueError:
            continue
        if dt <= target:
            best_idx = idx
        else:
            break
    return best_idx


class OpenMeteoGeocodingProvider:
    """Resolve city coordinates and metadata via Open-Meteo Geocoding API."""

    def __init__(self, http_client: ResilientHttpClient, base_url: str) -> None:
        self.http_client = http_client
        self.base_url = base_url

    async def search_city(self, city_name: str, country_code: str = "IN") -> GeocodedLocation | None:
        payload = await self.http_client.get_json(
            self.base_url,
            params={
                "name": city_name,
                "count": 5,
                "language": "en",
                "format": "json",
            },
        )
        if not isinstance(payload, dict):
            raise ProviderResponseError("Unexpected geocoding response structure.")

        results = payload.get("results") or []
        if not isinstance(results, list) or not results:
            return None

        preferred = next(
            (
                item
                for item in results
                if isinstance(item, dict)
                and str(item.get("country_code", "")).upper() == country_code.upper()
            ),
            results[0] if isinstance(results[0], dict) else None,
        )
        if not preferred:
            return None

        lat = _safe_float(preferred.get("latitude"))
        lon = _safe_float(preferred.get("longitude"))
        if not _is_valid_coords(lat, lon):
            return None

        return GeocodedLocation(
            name=str(preferred.get("name") or city_name),
            country=str(preferred.get("country") or "India"),
            latitude=round(lat, 4),
            longitude=round(lon, 4),
            elevation=_safe_float(preferred.get("elevation")),
            timezone=preferred.get("timezone"),
            admin1=preferred.get("admin1"),
            source="Open-Meteo Geocoding API",
        )


class OpenMeteoAirQualityProvider:
    """Fetch model-based pollutant concentrations and forecasts from Open-Meteo CAMS."""

    SOURCE_NAME = "Open-Meteo Air Quality API (Copernicus CAMS)"

    def __init__(self, http_client: ResilientHttpClient, base_url: str) -> None:
        self.http_client = http_client
        self.base_url = base_url

    async def fetch_city_air_quality(
        self,
        latitude: float,
        longitude: float,
    ) -> ParsedAirQualityData:
        payload = await self.http_client.get_json(
            self.base_url,
            params={
                "latitude": latitude,
                "longitude": longitude,
                "current": (
                    "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,"
                    "sulphur_dioxide,ozone,uv_index"
                ),
                "hourly": (
                    "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,"
                    "sulphur_dioxide,ozone,uv_index"
                ),
                "past_days": 1,
                "forecast_days": 5,
                "timezone": "auto",
            },
        )
        if not isinstance(payload, dict):
            raise ProviderResponseError("Unexpected Open-Meteo Air Quality response structure.")

        return self.parse_air_quality_payload(payload)

    async def fetch_grid_air_quality(
        self,
        coordinates: list[tuple[str, float, float]],
    ) -> list[tuple[str, ParsedAirQualityData]]:
        if not coordinates:
            return []

        lats = ",".join(f"{lat:.4f}" for _, lat, _ in coordinates)
        lons = ",".join(f"{lon:.4f}" for _, _, lon in coordinates)
        payload = await self.http_client.get_json(
            self.base_url,
            params={
                "latitude": lats,
                "longitude": lons,
                "current": (
                    "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,"
                    "sulphur_dioxide,ozone,uv_index"
                ),
                "hourly": (
                    "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,"
                    "sulphur_dioxide,ozone"
                ),
                "past_days": 1,
                "forecast_days": 1,
                "timezone": "auto",
            },
        )

        items = payload if isinstance(payload, list) else [payload]
        if len(items) != len(coordinates):
            raise ProviderResponseError(
                "Multi-coordinate Open-Meteo response count did not match requested points."
            )

        results: list[tuple[str, ParsedAirQualityData]] = []
        for (label, _, _), item in zip(coordinates, items):
            if isinstance(item, dict):
                results.append((label, self.parse_air_quality_payload(item)))
        return results

    def parse_air_quality_payload(self, payload: dict[str, Any]) -> ParsedAirQualityData:
        lat = _safe_float(payload.get("latitude"))
        lon = _safe_float(payload.get("longitude"))
        if not _is_valid_coords(lat, lon):
            raise ProviderResponseError("Air quality payload missing or invalid coordinates.")

        utc_offset = max(-50400, min(50400, _safe_int(payload.get("utc_offset_seconds"), 0)))
        tz_name = str(payload.get("timezone") or "Asia/Kolkata")[:64]
        current_block = payload.get("current") if isinstance(payload.get("current"), dict) else {}
        current_units = (
            payload.get("current_units") if isinstance(payload.get("current_units"), dict) else {}
        )
        hourly_block = payload.get("hourly") if isinstance(payload.get("hourly"), dict) else {}
        hourly_units = (
            payload.get("hourly_units") if isinstance(payload.get("hourly_units"), dict) else {}
        )

        hourly_times_raw = hourly_block.get("time")
        if not isinstance(hourly_times_raw, list):
            hourly_times = []
        else:
            hourly_times = [item for item in hourly_times_raw[:240] if isinstance(item, str)]

        current_time_raw = current_block.get("time")
        if not isinstance(current_time_raw, str) and hourly_times:
            current_time_raw = hourly_times[-1]

        observed_at = _parse_open_meteo_timestamp(current_time_raw, utc_offset)

        instantaneous_cpcb: dict[str, float | None] = {}
        for cpcb_key, om_field in OPEN_METEO_FIELD_MAP.items():
            instantaneous_cpcb[cpcb_key] = convert_pollutant_to_cpcb_unit(
                cpcb_key,
                _safe_float(current_block.get(om_field)),
                current_units.get(om_field),
            )

        hourly_series = _convert_hourly_series(hourly_block, hourly_units)
        current_idx = _find_current_hour_index(hourly_times, current_time_raw)

        rolling_concentrations = compute_rolling_window_averages(
            hourly_series,
            end_index=current_idx,
            enforce_min_capture=True,
        )
        aqi_result = calculate_cpcb_aqi(rolling_concentrations)
        averaging_window = (
            "24-hr rolling (PM2.5, PM10, NO2, SO2) & 8-hr rolling (CO, O3)"
        )

        # Only fall back to instantaneous snapshot when no hourly series was supplied at all;
        # when hourly series exists, respect CPCB minimum-capture rules strictly so
        # insufficient 24h/8h windows are reported as unavailable rather than mislabeled.
        if not aqi_result.aqi_available and not hourly_times:
            aqi_result = calculate_cpcb_aqi(instantaneous_cpcb)
            averaging_window = "Current model snapshot (hourly series unavailable)"
            effective_concentrations = instantaneous_cpcb
        else:
            effective_concentrations = rolling_concentrations

        # Build next 24h hourly forecast points starting after current_idx
        forecast_start = current_idx + 1 if current_idx >= 0 else 0
        hourly_forecast: list[dict[str, Any]] = []
        for idx in range(forecast_start, min(len(hourly_times), forecast_start + 24)):
            raw_ts = hourly_times[idx]
            try:
                local_dt = datetime.fromisoformat(raw_ts)
                time_label = local_dt.strftime("%H:%M")
                date_label = local_dt.strftime("%Y-%m-%d")
            except ValueError:
                time_label = str(raw_ts)[-5:]
                date_label = str(raw_ts)[:10] if len(str(raw_ts)) >= 10 else None

            # Compute rolling CPCB AQI for each forecast hour using continuous past+forecast window
            hour_avgs = compute_rolling_window_averages(
                hourly_series,
                end_index=idx,
                enforce_min_capture=True,
            )
            hour_aqi = calculate_cpcb_aqi(hour_avgs)
            pm25_val = hourly_series.get("PM2.5", [])
            pm10_val = hourly_series.get("PM10", [])
            hourly_forecast.append(
                {
                    "time": time_label,
                    "date": date_label,
                    "timestamp": _parse_open_meteo_timestamp(raw_ts, utc_offset),
                    "aqi": hour_aqi.aqi,
                    "status": hour_aqi.status,
                    "color": hour_aqi.color,
                    "pm2_5": round(pm25_val[idx], 1) if idx < len(pm25_val) and pm25_val[idx] is not None else None,
                    "pm10": round(pm10_val[idx], 1) if idx < len(pm10_val) and pm10_val[idx] is not None else None,
                }
            )

        daily_outlook = self._build_daily_outlook(
            hourly_times=hourly_times,
            hourly_series=hourly_series,
            current_time_raw=current_time_raw,
        )

        return ParsedAirQualityData(
            latitude=lat,
            longitude=lon,
            timezone=tz_name,
            utc_offset_seconds=utc_offset,
            observed_at=observed_at,
            concentrations_cpcb=effective_concentrations,
            instantaneous_cpcb=instantaneous_cpcb,
            aqi_result=aqi_result,
            uv_index=_safe_float(current_block.get("uv_index")),
            hourly_forecast=hourly_forecast,
            daily_outlook=daily_outlook,
            averaging_window=averaging_window,
            source=self.SOURCE_NAME,
        )

    @staticmethod
    def _build_daily_outlook(
        *,
        hourly_times: list[str],
        hourly_series: dict[str, list[float | None]],
        current_time_raw: str | None,
    ) -> list[dict[str, Any]]:
        if not hourly_times:
            return []

        try:
            current_date = (
                datetime.fromisoformat(current_time_raw).date()
                if current_time_raw
                else datetime.fromisoformat(hourly_times[0]).date()
            )
        except ValueError:
            return []

        day_indices: dict[str, list[int]] = {}
        for idx, raw_ts in enumerate(hourly_times):
            try:
                dt = datetime.fromisoformat(raw_ts).date()
            except ValueError:
                continue
            if dt < current_date:
                continue
            key = dt.isoformat()
            day_indices.setdefault(key, []).append(idx)

        outlook: list[dict[str, Any]] = []
        for offset, (date_str, indices) in enumerate(sorted(day_indices.items())[:5]):
            day_concentrations: dict[str, float | None] = {}
            for pollutant in POLLUTANT_ORDER:
                spec = CPCB_POLLUTANT_SPECS[pollutant]
                series = hourly_series.get(pollutant, [])
                # Preserve hourly slots (including None) so 8-hr rolling windows remain contiguous.
                day_slots = [
                    series[i] if i < len(series) else None
                    for i in indices
                ]
                valid_vals = [
                    v for v in day_slots
                    if v is not None and isinstance(v, (int, float)) and math.isfinite(v) and v >= 0
                ]
                # Official CPCB CUPS/82/2014-15 requires >= 16 valid hours in a 24-hr day.
                if len(valid_vals) < 16:
                    day_concentrations[pollutant] = None
                elif spec.averaging_hours == 8 and len(day_slots) >= 8:
                    # Daily CPCB rule for CO & O3: max of contiguous 8-hr rolling means (>=6/8 valid)
                    rolling_8h: list[float] = []
                    for j in range(len(day_slots) - 7):
                        block = [
                            v for v in day_slots[j : j + 8]
                            if v is not None and isinstance(v, (int, float)) and math.isfinite(v) and v >= 0
                        ]
                        if len(block) >= spec.min_required_hours:
                            rolling_8h.append(sum(block) / len(block))
                    day_concentrations[pollutant] = max(rolling_8h) if rolling_8h else None
                else:
                    day_concentrations[pollutant] = sum(valid_vals) / len(valid_vals)

            day_aqi = calculate_cpcb_aqi(day_concentrations)
            if offset == 0:
                label = "Today"
            elif offset == 1:
                label = "Tomorrow"
            else:
                label = datetime.fromisoformat(date_str).strftime("%a")

            outlook.append(
                {
                    "day": label,
                    "date": date_str,
                    "aqi": day_aqi.aqi,
                    "status": day_aqi.status,
                    "color": day_aqi.color,
                    "dominant_pollutant": day_aqi.dominant_pollutant,
                }
            )
        return outlook


class OpenMeteoWeatherProvider:
    """Fetch current meteorological conditions from Open-Meteo Weather Forecast API."""

    SOURCE_NAME = "Open-Meteo Weather Forecast API"

    def __init__(self, http_client: ResilientHttpClient, base_url: str) -> None:
        self.http_client = http_client
        self.base_url = base_url

    async def fetch_current_weather(
        self,
        latitude: float,
        longitude: float,
    ) -> ParsedWeatherData:
        payload = await self.http_client.get_json(
            self.base_url,
            params={
                "latitude": latitude,
                "longitude": longitude,
                "current": (
                    "temperature_2m,relative_humidity_2m,"
                    "wind_speed_10m,weather_code,uv_index"
                ),
                "timezone": "auto",
            },
        )
        if not isinstance(payload, dict):
            raise ProviderResponseError("Unexpected Open-Meteo Weather response structure.")

        return self.parse_weather_payload(payload)

    def parse_weather_payload(self, payload: dict[str, Any]) -> ParsedWeatherData:
        lat = _safe_float(payload.get("latitude"))
        lon = _safe_float(payload.get("longitude"))
        if not _is_valid_coords(lat, lon):
            raise ProviderResponseError("Weather payload missing or invalid coordinates.")

        utc_offset = max(-50400, min(50400, _safe_int(payload.get("utc_offset_seconds"), 0)))
        current_block = payload.get("current")
        if not isinstance(current_block, dict):
            raise ProviderResponseError("Weather payload missing 'current' object.")

        observed_at = _parse_open_meteo_timestamp(current_block.get("time"), utc_offset)

        temp_c = _safe_float(current_block.get("temperature_2m"))
        humidity_raw = _safe_float(current_block.get("relative_humidity_2m"))
        humidity = (
            max(0, min(100, round(humidity_raw))) if humidity_raw is not None else None
        )
        wind_raw = _safe_float(current_block.get("wind_speed_10m"))
        wind_kmh = round(wind_raw, 1) if wind_raw is not None and wind_raw >= 0 else None

        uv_raw = _safe_float(current_block.get("uv_index"))
        uv_index = round(uv_raw, 1) if uv_raw is not None and uv_raw >= 0 else None

        code_raw = current_block.get("weather_code")
        weather_code = int(code_raw) if isinstance(code_raw, (int, float)) and not isinstance(code_raw, bool) else None

        return ParsedWeatherData(
            latitude=lat,
            longitude=lon,
            observed_at=observed_at,
            temperature_c=round(temp_c, 1) if temp_c is not None else None,
            humidity_percent=humidity,
            wind_speed_kmh=wind_kmh,
            uv_index=uv_index,
            weather_code=weather_code,
            condition=describe_wmo_weather_code(weather_code),
            source=self.SOURCE_NAME,
        )
