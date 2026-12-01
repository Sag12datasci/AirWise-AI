from __future__ import annotations

import asyncio
import logging
import re
from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import Depends, HTTPException, Request, status

from app.core.config import Settings, get_settings
from app.providers.cpcb import CPCB_ATTRIBUTION, CPCBDataGovProvider, CPCBStationReading
from app.providers.http_client import ProviderError, ResilientHttpClient
from app.providers.open_meteo import (
    OPEN_METEO_ATTRIBUTION,
    GeocodedLocation,
    OpenMeteoAirQualityProvider,
    OpenMeteoGeocodingProvider,
    OpenMeteoWeatherProvider,
    ParsedAirQualityData,
    ParsedWeatherData,
)
from app.schemas.common import EnvironmentMetadata
from app.schemas.environment import (
    AQIForecastResponse,
    AQIMapResponse,
    CurrentAQIResponse,
    CurrentWeatherResponse,
    DailyForecastPoint,
    HourlyForecastPoint,
    LocationItem,
    LocationsResponse,
    MapPointItem,
    PollutantReading,
)
from app.services.ai_conversation import AIRateLimiter, InFlightDeduplicator
from app.services.cache import AsyncTTLCache, CacheEntry
from app.services.demo_data import BASE_HOURLY_CURVE, DEMO_CITIES
from app.utils.aqi import (
    CPCB_POLLUTANT_SPECS,
    POLLUTANT_ORDER,
    calculate_cpcb_aqi,
    describe_aqi_level,
    get_aqi_category,
)

logger = logging.getLogger("airwise.environment")

SAFE_CITY_PATTERN = re.compile(r"^[A-Za-z0-9\s\-\.\,']{1,80}$")

CITY_ALIASES: dict[str, str] = {
    "bangalore": "bengaluru",
}


class EnvironmentService:
    """Orchestrates live/model/station environmental providers, caching, and honest fallbacks."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.http_client = ResilientHttpClient(
            timeout_seconds=self.settings.provider_timeout_seconds,
            max_retries=self.settings.provider_max_retries,
            backoff_seconds=self.settings.provider_retry_backoff_seconds,
            transport=transport,
        )
        self.geocoding_provider = OpenMeteoGeocodingProvider(
            self.http_client,
            self.settings.open_meteo_geocoding_base_url,
        )
        self.aqi_provider = OpenMeteoAirQualityProvider(
            self.http_client,
            self.settings.open_meteo_aqi_base_url,
        )
        self.weather_provider = OpenMeteoWeatherProvider(
            self.http_client,
            self.settings.open_meteo_weather_base_url,
        )
        self.cpcb_provider = CPCBDataGovProvider(
            self.http_client,
            self.settings.cpcb_api_base_url,
            api_key=self.settings.active_cpcb_api_key,
        )

        self.geocode_cache: AsyncTTLCache[GeocodedLocation] = AsyncTTLCache(
            default_ttl_seconds=self.settings.geocode_cache_ttl_seconds,
            stale_ttl_seconds=self.settings.geocode_cache_ttl_seconds * 2,
        )
        self.aq_cache: AsyncTTLCache[ParsedAirQualityData] = AsyncTTLCache(
            default_ttl_seconds=self.settings.env_cache_ttl_seconds,
            stale_ttl_seconds=self.settings.env_stale_ttl_seconds,
        )
        self.cpcb_cache: AsyncTTLCache[list[CPCBStationReading]] = AsyncTTLCache(
            default_ttl_seconds=self.settings.env_cache_ttl_seconds,
            stale_ttl_seconds=self.settings.env_stale_ttl_seconds,
        )
        self.weather_cache: AsyncTTLCache[ParsedWeatherData] = AsyncTTLCache(
            default_ttl_seconds=self.settings.env_cache_ttl_seconds,
            stale_ttl_seconds=self.settings.env_stale_ttl_seconds,
        )
        self.map_cache: AsyncTTLCache[list[tuple[str, ParsedAirQualityData]]] = AsyncTTLCache(
            default_ttl_seconds=self.settings.env_cache_ttl_seconds,
            stale_ttl_seconds=self.settings.env_stale_ttl_seconds,
        )
        self._deduplicator = InFlightDeduplicator()
        self.env_rate_limiter = AIRateLimiter(
            max_requests=self.settings.env_rate_limit_max_requests,
            window_seconds=self.settings.env_rate_limit_window_seconds,
        )
        self.invalid_rate_limiter = AIRateLimiter(
            max_requests=self.settings.invalid_rate_limit_max_requests,
            window_seconds=self.settings.env_rate_limit_window_seconds,
        )

    async def _enforce_rate_limit(
        self,
        *,
        limiter: AIRateLimiter,
        bucket_key: str,
        message: str,
    ) -> None:
        allowed, retry_after = await limiter.check_and_consume(bucket_key)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=message,
                headers={"Retry-After": str(retry_after)},
            )

    async def _resolve_supported_city_guarded(
        self,
        city: str,
        *,
        client_key: str | None = None,
    ) -> dict[str, Any]:
        if client_key is not None:
            await self._enforce_rate_limit(
                limiter=self.env_rate_limiter,
                bucket_key=f"env:{client_key}",
                message="Too many environmental data requests. Please wait briefly before retrying.",
            )
        try:
            return self._resolve_supported_city(city)
        except HTTPException:
            if client_key is not None:
                await self._enforce_rate_limit(
                    limiter=self.invalid_rate_limiter,
                    bucket_key=f"invalid-env:{client_key}",
                    message="Too many invalid location requests. Please wait briefly before retrying.",
                )
            raise

    def _resolve_supported_city(self, city: str) -> dict[str, Any]:
        cleaned = city.strip()
        if not cleaned or not SAFE_CITY_PATTERN.match(cleaned):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="City name contains unsupported characters.",
            )

        key = CITY_ALIASES.get(cleaned.lower(), cleaned.lower())
        record = DEMO_CITIES.get(key)
        if not record:
            available = ", ".join(item["name"] for item in DEMO_CITIES.values())
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Environmental data is unavailable for '{cleaned}'. Available cities: {available}.",
            )
        return record

    async def _resolve_city_coordinates(self, city_record: dict[str, Any]) -> LocationItem:
        city_id = city_record["id"]
        fallback = LocationItem(
            id=city_id,
            name=city_record["name"],
            country=city_record["country"],
            latitude=city_record["latitude"],
            longitude=city_record["longitude"],
            timezone="Asia/Kolkata",
            is_demo=not self.settings.enable_live_providers,
            source="Verified City Catalog",
        )

        if not self.settings.enable_live_providers:
            return fallback

        cached = await self.geocode_cache.get_fresh(city_id)
        if cached is not None:
            geo = cached.value
            return LocationItem(
                id=city_id,
                name=city_record["name"],
                country=geo.country,
                state=geo.admin1,
                latitude=geo.latitude,
                longitude=geo.longitude,
                timezone=geo.timezone or "Asia/Kolkata",
                elevation=geo.elevation,
                is_demo=False,
                source=geo.source,
            )

        try:
            geo = await self._deduplicator.run(
                f"geocode:{city_id}",
                lambda: self.geocoding_provider.search_city(
                    city_record["name"], country_code="IN"
                ),
            )
            if geo is not None:
                await self.geocode_cache.set(city_id, geo)
                return LocationItem(
                    id=city_id,
                    name=city_record["name"],
                    country=geo.country,
                    state=geo.admin1,
                    latitude=geo.latitude,
                    longitude=geo.longitude,
                    timezone=geo.timezone or "Asia/Kolkata",
                    elevation=geo.elevation,
                    is_demo=False,
                    source=geo.source,
                )
        except ProviderError as exc:
            logger.warning("Geocoding lookup failed for %s: %s", city_id, exc)

        return fallback

    async def get_locations(self, *, client_key: str | None = None) -> LocationsResponse:
        if client_key is not None:
            await self._enforce_rate_limit(
                limiter=self.env_rate_limiter,
                bucket_key=f"env:{client_key}",
                message="Too many location requests. Please wait briefly before retrying.",
            )
        now = datetime.now(UTC)
        items = list(
            await asyncio.gather(
                *(
                    self._resolve_city_coordinates(city_record)
                    for city_record in DEMO_CITIES.values()
                )
            )
        )
        any_geocoded = any(loc.source == "Open-Meteo Geocoding API" for loc in items)

        if self.settings.enable_live_providers and any_geocoded:
            metadata = EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="live",
                data_type="reference_metadata",
                freshness="fresh",
                source="Open-Meteo Geocoding API",
                attribution="City coordinates verified via Open-Meteo Geocoding API (GeoNames / CC BY 4.0).",
                retrieved_at=now,
                disclaimer="Supported Indian monitoring cities with provider-verified reference coordinates.",
            )
        elif self.settings.enable_live_providers:
            metadata = EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="live",
                data_type="reference_metadata",
                freshness="fresh",
                source="Verified City Catalog",
                attribution=None,
                retrieved_at=now,
                disclaimer="Supported Indian monitoring cities using verified fallback coordinates.",
            )
        else:
            metadata = EnvironmentMetadata(
                is_demo=True,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="demonstration",
                data_type="demonstration",
                freshness="fallback",
                source="AirWise AI Demonstration Catalog",
                retrieved_at=now,
                disclaimer="Supported demonstration cities (live providers disabled).",
            )

        return LocationsResponse(locations=items, total=len(items), metadata=metadata)

    async def _fetch_or_get_open_meteo_aq(
        self,
        city_record: dict[str, Any],
    ) -> tuple[ParsedAirQualityData | None, CacheEntry[ParsedAirQualityData] | None, bool, bool]:
        """Return (data, cache_entry, cache_hit, is_stale)."""
        city_id = city_record["id"]
        fresh_entry = await self.aq_cache.get_fresh(city_id)
        if fresh_entry is not None:
            return fresh_entry.value, fresh_entry, True, False

        location = await self._resolve_city_coordinates(city_record)
        try:
            async def _fetch_and_cache() -> tuple[ParsedAirQualityData, CacheEntry[ParsedAirQualityData]]:
                parsed = await self.aqi_provider.fetch_city_air_quality(
                    location.latitude,
                    location.longitude,
                )
                entry = await self.aq_cache.set(city_id, parsed)
                return parsed, entry

            parsed, entry = await self._deduplicator.run(
                f"om-aq:{city_id}",
                _fetch_and_cache,
            )
            return parsed, entry, False, False
        except ProviderError as exc:
            logger.warning("Open-Meteo Air Quality fetch failed for %s: %s", city_id, exc)
            stale_entry = await self.aq_cache.get_stale(city_id)
            if stale_entry is not None:
                return stale_entry.value, stale_entry, True, True
            return None, None, False, False

    async def _fetch_or_get_cpcb_stations(
        self,
        city_record: dict[str, Any],
    ) -> tuple[list[CPCBStationReading], CacheEntry[list[CPCBStationReading]] | None, bool, bool]:
        if not self.cpcb_provider.is_configured:
            return [], None, False, False

        city_id = city_record["id"]
        fresh_entry = await self.cpcb_cache.get_fresh(city_id)
        if fresh_entry is not None:
            return fresh_entry.value, fresh_entry, True, False

        try:
            async def _fetch_and_cache() -> tuple[list[CPCBStationReading], CacheEntry[list[CPCBStationReading]] | None]:
                stations = await self.cpcb_provider.fetch_city_stations(city_record["name"])
                if stations:
                    entry = await self.cpcb_cache.set(city_id, stations)
                    return stations, entry
                return [], None

            stations, entry = await self._deduplicator.run(
                f"cpcb:{city_id}",
                _fetch_and_cache,
            )
            return stations, entry, False, False
        except ProviderError as exc:
            logger.warning("CPCB data.gov.in fetch failed for %s: %s", city_id, exc)
            stale_entry = await self.cpcb_cache.get_stale(city_id)
            if stale_entry is not None:
                return stale_entry.value, stale_entry, True, True
            return [], None, False, False

    async def get_current_aqi(
        self,
        city: str,
        *,
        client_key: str | None = None,
    ) -> CurrentAQIResponse:
        city_record = await self._resolve_supported_city_guarded(city, client_key=client_key)
        now = datetime.now(UTC)

        if self.settings.enable_live_providers:
            stations, cpcb_entry, cpcb_hit, cpcb_stale = await self._fetch_or_get_cpcb_stations(
                city_record
            )
            valid_stations = [s for s in stations if s.aqi_result.aqi_available]
            if valid_stations and not cpcb_stale:
                return self._build_cpcb_current_aqi(
                    city_record, valid_stations, cpcb_entry, cpcb_hit, False, now
                )

            aq_data, aq_entry, aq_hit, aq_stale = await self._fetch_or_get_open_meteo_aq(
                city_record
            )
            if aq_data is not None and not aq_stale:
                return self._build_open_meteo_current_aqi(
                    city_record, aq_data, aq_entry, aq_hit, False, now
                )

            if valid_stations and cpcb_stale:
                return self._build_cpcb_current_aqi(
                    city_record, valid_stations, cpcb_entry, cpcb_hit, True, now
                )
            if aq_data is not None and aq_stale:
                return self._build_open_meteo_current_aqi(
                    city_record, aq_data, aq_entry, aq_hit, True, now
                )

        if self.settings.enable_demo_fallback:
            return self._build_demo_current_aqi(city_record, now)

        return CurrentAQIResponse(
            city=city_record["name"],
            country=city_record["country"],
            latitude=city_record["latitude"],
            longitude=city_record["longitude"],
            aqi=None,
            aqi_available=False,
            status="Unavailable",
            color="#94A3B8",
            dominant_pollutant=None,
            description=describe_aqi_level(None),
            pollutants=[],
            sub_indices={},
            available_pollutant_count=0,
            observed_at=None,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="unavailable",
                data_type="unavailable",
                freshness="unavailable",
                source="None available",
                retrieved_at=now,
                disclaimer="Upstream environmental data providers are currently unavailable.",
            ),
        )

    @staticmethod
    def _build_pollutant_readings(
        concentrations: dict[str, float | None],
        sub_indices: dict[str, int],
    ) -> list[PollutantReading]:
        readings: list[PollutantReading] = []
        for key in POLLUTANT_ORDER:
            spec = CPCB_POLLUTANT_SPECS[key]
            raw_val = concentrations.get(key)
            rounded_val = (
                round(raw_val, 2 if key == "CO" else 1) if raw_val is not None else None
            )
            readings.append(
                PollutantReading(
                    name=spec.display_name,
                    value=rounded_val,
                    unit=spec.cpcb_unit,
                    averaging_period=f"{spec.averaging_hours}-hr",
                    sub_index=sub_indices.get(key),
                )
            )
        return readings

    def _build_cpcb_current_aqi(
        self,
        city_record: dict[str, Any],
        valid_stations: list[CPCBStationReading],
        entry: CacheEntry[list[CPCBStationReading]] | None,
        cache_hit: bool,
        is_stale: bool,
        now: datetime,
    ) -> CurrentAQIResponse:
        # Aggregate valid CPCB station readings per pollutant across reporting stations
        agg: dict[str, float | None] = {}
        for key in POLLUTANT_ORDER:
            vals = [
                s.concentrations_cpcb[key]
                for s in valid_stations
                if s.concentrations_cpcb.get(key) is not None
            ]
            agg[key] = (sum(vals) / len(vals)) if vals else None

        aqi_res = calculate_cpcb_aqi(agg)
        observed_times = [s.observed_at for s in valid_stations if s.observed_at is not None]
        observed_at = max(observed_times) if observed_times else None
        pollutants = self._build_pollutant_readings(agg, aqi_res.sub_indices)

        return CurrentAQIResponse(
            city=city_record["name"],
            country=city_record["country"],
            latitude=city_record["latitude"],
            longitude=city_record["longitude"],
            aqi=aqi_res.aqi,
            aqi_available=aqi_res.aqi_available,
            status=aqi_res.status,
            color=aqi_res.color,
            dominant_pollutant=aqi_res.dominant_pollutant,
            description=describe_aqi_level(aqi_res.aqi, is_estimated=False),
            pollutants=pollutants,
            sub_indices=aqi_res.sub_indices,
            available_pollutant_count=len(aqi_res.sub_indices),
            observed_at=observed_at,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=not is_stale,
                is_estimated=False,
                is_stale=is_stale,
                data_mode="stale" if is_stale else "live",
                data_type="measured_station",
                freshness="stale" if is_stale else "fresh",
                source=CPCBDataGovProvider.SOURCE_NAME,
                attribution=CPCB_ATTRIBUTION,
                aqi_calculation_note=(
                    f"Official India CPCB AQI aggregated from {len(valid_stations)} "
                    "reporting monitoring station(s)."
                ),
                averaging_window="CPCB station-reported averaging periods",
                observed_at=observed_at,
                retrieved_at=now,
                cache_expires_at=entry.expires_at if entry else None,
                cache_hit=cache_hit,
                disclaimer=(
                    "Stale cached CPCB station readings; live refresh failed."
                    if is_stale
                    else "Measured monitoring station readings via CPCB / data.gov.in."
                ),
            ),
        )

    def _build_open_meteo_current_aqi(
        self,
        city_record: dict[str, Any],
        aq_data: ParsedAirQualityData,
        entry: CacheEntry[ParsedAirQualityData] | None,
        cache_hit: bool,
        is_stale: bool,
        now: datetime,
    ) -> CurrentAQIResponse:
        aqi_res = aq_data.aqi_result
        pollutants = self._build_pollutant_readings(
            aq_data.concentrations_cpcb,
            aqi_res.sub_indices,
        )
        description = (
            describe_aqi_level(aqi_res.aqi, is_estimated=True)
            if aqi_res.aqi_available
            else (aqi_res.reason or describe_aqi_level(None))
        )
        disclaimer = (
            "Stale cached model-based air quality estimate; upstream provider refresh failed."
            if is_stale
            else (
                "Estimated India CPCB-style AQI derived from Copernicus CAMS atmospheric "
                "model data via Open-Meteo (not an official CPCB ground station measurement)."
            )
        )

        return CurrentAQIResponse(
            city=city_record["name"],
            country=city_record["country"],
            latitude=aq_data.latitude,
            longitude=aq_data.longitude,
            aqi=aqi_res.aqi,
            aqi_available=aqi_res.aqi_available,
            status=aqi_res.status,
            color=aqi_res.color,
            dominant_pollutant=aqi_res.dominant_pollutant,
            description=description,
            pollutants=pollutants,
            sub_indices=aqi_res.sub_indices,
            available_pollutant_count=len(aqi_res.sub_indices),
            observed_at=aq_data.observed_at,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=True,
                is_stale=is_stale,
                data_mode="stale" if is_stale else "estimated",
                data_type="model_estimate",
                freshness="stale" if is_stale else "fresh",
                source=aq_data.source,
                attribution=OPEN_METEO_ATTRIBUTION,
                aqi_calculation_note=(
                    "Estimated CPCB-style AQI computed from Open-Meteo CAMS model "
                    "concentrations using official India CPCB breakpoints."
                    if aqi_res.aqi_available
                    else (aqi_res.reason or "Insufficient pollutant data for CPCB AQI.")
                ),
                averaging_window=aq_data.averaging_window,
                observed_at=aq_data.observed_at,
                retrieved_at=now,
                cache_expires_at=entry.expires_at if entry else None,
                cache_hit=cache_hit,
                disclaimer=disclaimer,
            ),
        )

    def _build_demo_current_aqi(
        self,
        city_record: dict[str, Any],
        now: datetime,
    ) -> CurrentAQIResponse:
        category = get_aqi_category(city_record["aqi"])
        pollutants = [
            PollutantReading(name=item["name"], value=item["value"], unit=item["unit"])
            for item in city_record["pollutants"]
        ]
        return CurrentAQIResponse(
            city=city_record["name"],
            country=city_record["country"],
            latitude=city_record["latitude"],
            longitude=city_record["longitude"],
            aqi=city_record["aqi"],
            aqi_available=True,
            status=category.label,
            color=category.color,
            dominant_pollutant=city_record["dominant_pollutant"],
            description=city_record["description"],
            pollutants=pollutants,
            sub_indices={},
            available_pollutant_count=len(pollutants),
            observed_at=now,
            metadata=EnvironmentMetadata(
                is_demo=True,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="demonstration",
                data_type="demonstration",
                freshness="fallback",
                source="AirWise AI Demonstration Fallback",
                aqi_calculation_note="Simulated demonstration sample values.",
                observed_at=now,
                retrieved_at=now,
                disclaimer=(
                    "Demonstration fallback active because live environmental providers "
                    "are unavailable or disabled. Not live sensor or model data."
                ),
            ),
        )

    async def get_aqi_forecast(
        self,
        city: str,
        hours: int = 12,
        *,
        client_key: str | None = None,
    ) -> AQIForecastResponse:
        city_record = await self._resolve_supported_city_guarded(city, client_key=client_key)
        now = datetime.now(UTC)

        if self.settings.enable_live_providers:
            aq_data, aq_entry, aq_hit, aq_stale = await self._fetch_or_get_open_meteo_aq(
                city_record
            )
            if aq_data is not None:
                hourly_points = [
                    HourlyForecastPoint(**point)
                    for point in aq_data.hourly_forecast[:hours]
                ]
                daily_points = [
                    DailyForecastPoint(**point)
                    for point in aq_data.daily_outlook
                ]
                return AQIForecastResponse(
                    city=city_record["name"],
                    country=city_record["country"],
                    timezone=aq_data.timezone,
                    utc_offset_seconds=aq_data.utc_offset_seconds,
                    hours_requested=hours,
                    hourly=hourly_points,
                    daily=daily_points,
                    generated_at=aq_data.observed_at,
                    metadata=EnvironmentMetadata(
                        is_demo=False,
                        is_live=False,
                        is_estimated=True,
                        is_stale=aq_stale,
                        data_mode="stale" if aq_stale else "forecast",
                        data_type="model_forecast",
                        freshness="stale" if aq_stale else "fresh",
                        source=aq_data.source,
                        attribution=OPEN_METEO_ATTRIBUTION,
                        aqi_calculation_note=(
                            "Hourly and 5-day CPCB-style AQI forecasts derived from "
                            "Open-Meteo CAMS atmospheric model forecasts."
                        ),
                        averaging_window=aq_data.averaging_window,
                        observed_at=aq_data.observed_at,
                        retrieved_at=now,
                        cache_expires_at=aq_entry.expires_at if aq_entry else None,
                        cache_hit=aq_hit,
                        disclaimer=(
                            "Stale cached AQI forecast; upstream provider refresh failed."
                            if aq_stale
                            else (
                                "Model-based hourly & daily CPCB-style AQI forecast via "
                                "Open-Meteo CAMS (not an official CPCB regulatory forecast)."
                            )
                        ),
                    ),
                )

        if self.settings.enable_demo_fallback:
            return self._build_demo_forecast(city_record, hours, now)

        return AQIForecastResponse(
            city=city_record["name"],
            country=city_record["country"],
            hours_requested=hours,
            hourly=[],
            daily=[],
            generated_at=now,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="unavailable",
                data_type="unavailable",
                freshness="unavailable",
                source="None available",
                retrieved_at=now,
                disclaimer="Hourly AQI forecast is currently unavailable.",
            ),
        )

    def _build_demo_forecast(
        self,
        city_record: dict[str, Any],
        hours: int,
        now: datetime,
    ) -> AQIForecastResponse:
        offset = city_record["hourly_offset"]
        hourly_points: list[HourlyForecastPoint] = []
        for time_label, base_aqi in BASE_HOURLY_CURVE[:hours]:
            aqi_value = max(15, min(500, base_aqi + offset))
            category = get_aqi_category(aqi_value)
            hourly_points.append(
                HourlyForecastPoint(
                    time=time_label,
                    date=None,
                    timestamp=None,
                    aqi=aqi_value,
                    status=category.label,
                    color=category.color,
                )
            )
        return AQIForecastResponse(
            city=city_record["name"],
            country=city_record["country"],
            timezone="Asia/Kolkata",
            utc_offset_seconds=19800,
            hours_requested=hours,
            hourly=hourly_points,
            daily=[],
            generated_at=now,
            metadata=EnvironmentMetadata(
                is_demo=True,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="demonstration",
                data_type="demonstration",
                freshness="fallback",
                source="AirWise AI Demonstration Fallback",
                observed_at=now,
                retrieved_at=now,
                disclaimer=(
                    "Demonstration fallback hourly forecast active because live "
                    "forecast providers are unavailable or disabled."
                ),
            ),
        )

    async def get_current_weather(
        self,
        city: str,
        *,
        client_key: str | None = None,
    ) -> CurrentWeatherResponse:
        city_record = await self._resolve_supported_city_guarded(city, client_key=client_key)
        city_id = city_record["id"]
        now = datetime.now(UTC)

        if self.settings.enable_live_providers:
            fresh_entry = await self.weather_cache.get_fresh(city_id)
            if fresh_entry is not None:
                return self._build_live_weather(
                    city_record, fresh_entry.value, fresh_entry, True, False, now
                )

            location = await self._resolve_city_coordinates(city_record)
            try:
                async def _fetch_and_cache() -> tuple[ParsedWeatherData, CacheEntry[ParsedWeatherData]]:
                    weather = await self.weather_provider.fetch_current_weather(
                        location.latitude,
                        location.longitude,
                    )
                    entry = await self.weather_cache.set(city_id, weather)
                    return weather, entry

                weather, entry = await self._deduplicator.run(
                    f"om-weather:{city_id}",
                    _fetch_and_cache,
                )
                return self._build_live_weather(
                    city_record, weather, entry, False, False, now
                )
            except ProviderError as exc:
                logger.warning("Open-Meteo Weather fetch failed for %s: %s", city_id, exc)
                stale_entry = await self.weather_cache.get_stale(city_id)
                if stale_entry is not None:
                    return self._build_live_weather(
                        city_record, stale_entry.value, stale_entry, True, True, now
                    )

        if self.settings.enable_demo_fallback:
            weather = city_record["weather"]
            return CurrentWeatherResponse(
                city=city_record["name"],
                country=city_record["country"],
                temperature_c=weather["temperature_c"],
                humidity_percent=weather["humidity_percent"],
                wind_speed_kmh=weather["wind_speed_kmh"],
                uv_index=weather["uv_index"],
                weather_code=None,
                condition=weather["condition"],
                observed_at=now,
                metadata=EnvironmentMetadata(
                    is_demo=True,
                    is_live=False,
                    is_estimated=False,
                    is_stale=False,
                    data_mode="demonstration",
                    data_type="demonstration",
                    freshness="fallback",
                    source="AirWise AI Demonstration Fallback",
                    observed_at=now,
                    retrieved_at=now,
                    disclaimer=(
                        "Demonstration fallback weather readings active because live "
                        "weather providers are unavailable or disabled."
                    ),
                ),
            )

        return CurrentWeatherResponse(
            city=city_record["name"],
            country=city_record["country"],
            condition="Unavailable",
            observed_at=None,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="unavailable",
                data_type="unavailable",
                freshness="unavailable",
                source="None available",
                retrieved_at=now,
                disclaimer="Live weather data is currently unavailable.",
            ),
        )

    @staticmethod
    def _build_live_weather(
        city_record: dict[str, Any],
        weather: ParsedWeatherData,
        entry: CacheEntry[ParsedWeatherData] | None,
        cache_hit: bool,
        is_stale: bool,
        now: datetime,
    ) -> CurrentWeatherResponse:
        return CurrentWeatherResponse(
            city=city_record["name"],
            country=city_record["country"],
            temperature_c=weather.temperature_c,
            humidity_percent=weather.humidity_percent,
            wind_speed_kmh=weather.wind_speed_kmh,
            uv_index=weather.uv_index,
            weather_code=weather.weather_code,
            condition=weather.condition,
            observed_at=weather.observed_at,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=True,
                is_stale=is_stale,
                data_mode="stale" if is_stale else "estimated",
                data_type="model_estimate",
                freshness="stale" if is_stale else "fresh",
                source=weather.source,
                attribution=OPEN_METEO_ATTRIBUTION,
                observed_at=weather.observed_at,
                retrieved_at=now,
                cache_expires_at=entry.expires_at if entry else None,
                cache_hit=cache_hit,
                disclaimer=(
                    "Stale cached model-based weather conditions; upstream refresh failed."
                    if is_stale
                    else (
                        "Model-based current weather conditions from Open-Meteo Weather "
                        "Forecast API (CC BY 4.0); not a physical weather station measurement."
                    )
                ),
            ),
        )

    async def get_aqi_map(
        self,
        city: str,
        *,
        client_key: str | None = None,
    ) -> AQIMapResponse:
        city_record = await self._resolve_supported_city_guarded(city, client_key=client_key)
        city_id = city_record["id"]
        now = datetime.now(UTC)
        location = await self._resolve_city_coordinates(city_record)
        center = [location.latitude, location.longitude]

        if self.settings.enable_live_providers:
            stations, cpcb_entry, cpcb_hit, cpcb_stale = await self._fetch_or_get_cpcb_stations(
                city_record
            )
            if stations and not cpcb_stale:
                return self._build_cpcb_map_response(
                    city_record, center, stations, cpcb_entry, cpcb_hit, False, now
                )

            grid_points, grid_entry, grid_hit, grid_stale = await self._fetch_or_get_grid_map(
                city_record, location
            )
            if grid_points and not grid_stale:
                return self._build_grid_map_response(
                    city_record, center, grid_points, grid_entry, grid_hit, False, now
                )

            if stations and cpcb_stale:
                return self._build_cpcb_map_response(
                    city_record, center, stations, cpcb_entry, cpcb_hit, True, now
                )
            if grid_points and grid_stale:
                return self._build_grid_map_response(
                    city_record, center, grid_points, grid_entry, grid_hit, True, now
                )

        # Never invent monitoring stations or map coordinates when provider data is unavailable.
        return AQIMapResponse(
            city=city_record["name"],
            country=city_record["country"],
            center=center,
            zoom=10,
            points=[],
            total=0,
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=False,
                is_stale=False,
                data_mode="unavailable",
                data_type="unavailable",
                freshness="unavailable",
                source="None available",
                retrieved_at=now,
                disclaimer=(
                    "No genuine monitoring station or model-grid data is currently available "
                    "for this city. AirWise AI does not display fabricated map stations."
                ),
            ),
        )

    async def _fetch_or_get_grid_map(
        self,
        city_record: dict[str, Any],
        location: LocationItem,
    ) -> tuple[
        list[tuple[str, ParsedAirQualityData]],
        CacheEntry[list[tuple[str, ParsedAirQualityData]]] | None,
        bool,
        bool,
    ]:
        city_id = city_record["id"]
        fresh_entry = await self.map_cache.get_fresh(city_id)
        if fresh_entry is not None:
            return fresh_entry.value, fresh_entry, True, False

        lat, lon = location.latitude, location.longitude
        offsets = [
            ("City Grid Center", lat, lon),
            ("North Grid", lat + 0.4, lon),
            ("South Grid", lat - 0.4, lon),
            ("East Grid", lat, lon + 0.4),
            ("West Grid", lat, lon - 0.4),
        ]
        try:
            async def _fetch_and_cache() -> tuple[
                list[tuple[str, ParsedAirQualityData]],
                CacheEntry[list[tuple[str, ParsedAirQualityData]]],
            ]:
                raw_points = await self.aqi_provider.fetch_grid_air_quality(offsets)
                # Deduplicate by snapped Open-Meteo grid coordinates so no identical cell repeats
                deduped: list[tuple[str, ParsedAirQualityData]] = []
                seen_coords: set[tuple[float, float]] = set()
                for label, parsed in raw_points:
                    coord_key = (round(parsed.latitude, 3), round(parsed.longitude, 3))
                    if coord_key in seen_coords:
                        continue
                    seen_coords.add(coord_key)
                    deduped.append((label, parsed))
                entry = await self.map_cache.set(city_id, deduped)
                return deduped, entry

            deduped, entry = await self._deduplicator.run(
                f"om-map:{city_id}",
                _fetch_and_cache,
            )
            return deduped, entry, False, False
        except ProviderError as exc:
            logger.warning("Open-Meteo grid map fetch failed for %s: %s", city_id, exc)
            stale_entry = await self.map_cache.get_stale(city_id)
            if stale_entry is not None:
                return stale_entry.value, stale_entry, True, True
            return [], None, False, False

    @staticmethod
    def _build_cpcb_map_response(
        city_record: dict[str, Any],
        center: list[float],
        stations: list[CPCBStationReading],
        entry: CacheEntry[list[CPCBStationReading]] | None,
        cache_hit: bool,
        is_stale: bool,
        now: datetime,
    ) -> AQIMapResponse:
        points: list[MapPointItem] = []
        observed_times: list[datetime] = []
        for st in stations:
            if st.observed_at:
                observed_times.append(st.observed_at)
            pm25 = st.concentrations_cpcb.get("PM2.5")
            pm10 = st.concentrations_cpcb.get("PM10")
            points.append(
                MapPointItem(
                    id=st.station_id,
                    name=st.station_name,
                    point_type="measured_station",
                    latitude=st.latitude,
                    longitude=st.longitude,
                    aqi=st.aqi_result.aqi,
                    aqi_available=st.aqi_result.aqi_available,
                    status=st.aqi_result.status,
                    color=st.aqi_result.color,
                    pm25=round(pm25, 1) if pm25 is not None else None,
                    pm10=round(pm10, 1) if pm10 is not None else None,
                    dominant_pollutant=st.aqi_result.dominant_pollutant,
                    source=st.source,
                    observed_at=st.observed_at,
                )
            )
        observed_at = max(observed_times) if observed_times else None
        return AQIMapResponse(
            city=city_record["name"],
            country=city_record["country"],
            center=center,
            zoom=11,
            points=points,
            total=len(points),
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=not is_stale,
                is_estimated=False,
                is_stale=is_stale,
                data_mode="stale" if is_stale else "live",
                data_type="measured_station",
                freshness="stale" if is_stale else "fresh",
                source=CPCBDataGovProvider.SOURCE_NAME,
                attribution=CPCB_ATTRIBUTION,
                aqi_calculation_note="Official CPCB monitoring station readings.",
                observed_at=observed_at,
                retrieved_at=now,
                cache_expires_at=entry.expires_at if entry else None,
                cache_hit=cache_hit,
                disclaimer=(
                    "Stale cached CPCB station map data; refresh failed."
                    if is_stale
                    else "Official CPCB continuous ambient air quality monitoring stations."
                ),
            ),
        )

    @staticmethod
    def _build_grid_map_response(
        city_record: dict[str, Any],
        center: list[float],
        grid_points: list[tuple[str, ParsedAirQualityData]],
        entry: CacheEntry[list[tuple[str, ParsedAirQualityData]]] | None,
        cache_hit: bool,
        is_stale: bool,
        now: datetime,
    ) -> AQIMapResponse:
        points: list[MapPointItem] = []
        observed_times: list[datetime] = []
        for idx, (label, parsed) in enumerate(grid_points, start=1):
            observed_times.append(parsed.observed_at)
            pm25 = parsed.concentrations_cpcb.get("PM2.5")
            pm10 = parsed.concentrations_cpcb.get("PM10")
            points.append(
                MapPointItem(
                    id=f"{city_record['id']}-grid-{idx}",
                    name=f"{city_record['name']} · {label}",
                    point_type="model_grid",
                    latitude=round(parsed.latitude, 4),
                    longitude=round(parsed.longitude, 4),
                    aqi=parsed.aqi_result.aqi,
                    aqi_available=parsed.aqi_result.aqi_available,
                    status=parsed.aqi_result.status,
                    color=parsed.aqi_result.color,
                    pm25=round(pm25, 1) if pm25 is not None else None,
                    pm10=round(pm10, 1) if pm10 is not None else None,
                    dominant_pollutant=parsed.aqi_result.dominant_pollutant,
                    source=parsed.source,
                    observed_at=parsed.observed_at,
                )
            )
        observed_at = max(observed_times) if observed_times else None
        return AQIMapResponse(
            city=city_record["name"],
            country=city_record["country"],
            center=center,
            zoom=9,
            points=points,
            total=len(points),
            metadata=EnvironmentMetadata(
                is_demo=False,
                is_live=False,
                is_estimated=True,
                is_stale=is_stale,
                data_mode="stale" if is_stale else "estimated",
                data_type="model_grid",
                freshness="stale" if is_stale else "fresh",
                source=OpenMeteoAirQualityProvider.SOURCE_NAME,
                attribution=OPEN_METEO_ATTRIBUTION,
                aqi_calculation_note=(
                    "Estimated CPCB-style AQI computed across Open-Meteo CAMS ~40 km "
                    "model grid cells (not physical ground monitoring stations)."
                ),
                observed_at=observed_at,
                retrieved_at=now,
                cache_expires_at=entry.expires_at if entry else None,
                cache_hit=cache_hit,
                disclaimer=(
                    "Stale cached model-grid air quality estimates; refresh failed."
                    if is_stale
                    else (
                        "Open-Meteo Copernicus CAMS model-grid estimates around the selected "
                        "city. Not physical CPCB monitoring stations."
                    )
                ),
            ),
        )


_default_service: EnvironmentService | None = None


def get_environment_service(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> EnvironmentService:
    """Return app-scoped EnvironmentService bound to current Settings."""
    registry: dict[int, EnvironmentService] | None = getattr(
        request.app.state, "_environment_services", None
    )
    if registry is None:
        registry = {}
        request.app.state._environment_services = registry

    cache_key = id(settings)
    svc = registry.get(cache_key)
    if svc is None:
        svc = EnvironmentService(settings=settings)
        registry[cache_key] = svc
    return svc


def reset_environment_service() -> None:
    """Reset the legacy singleton EnvironmentService (no-op for app-scoped services)."""
    global _default_service
    _default_service = None
