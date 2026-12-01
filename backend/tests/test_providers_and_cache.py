from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.providers.cpcb import CPCBDataGovProvider
from app.providers.http_client import (
    ProviderRateLimitError,
    ProviderResponseError,
    ProviderTimeoutError,
    ResilientHttpClient,
)
from app.api.v1.endpoints.environment import get_environment_service
from app.schemas.environment import AQIMapResponse, CurrentAQIResponse, CurrentWeatherResponse
from app.services.cache import AsyncTTLCache
from app.services.environment_service import EnvironmentService


@pytest.mark.anyio
async def test_ttl_cache_fresh_stale_and_expired() -> None:
    cache: AsyncTTLCache[str] = AsyncTTLCache(default_ttl_seconds=60, stale_ttl_seconds=180)
    t0 = datetime(2026, 11, 28, 12, 0, tzinfo=UTC)
    await cache.set("kolkata", "payload-1", now=t0)

    # Fresh at +30s
    fresh = await cache.get_fresh("kolkata", now=t0 + timedelta(seconds=30))
    assert fresh is not None
    assert fresh.value == "payload-1"

    # Expired fresh TTL at +90s, but available in stale window
    assert await cache.get_fresh("kolkata", now=t0 + timedelta(seconds=90)) is None
    stale = await cache.get_stale("kolkata", now=t0 + timedelta(seconds=90))
    assert stale is not None
    assert stale.value == "payload-1"

    # Past stale TTL at +200s -> purged
    assert await cache.get_stale("kolkata", now=t0 + timedelta(seconds=200)) is None


@pytest.mark.anyio
async def test_http_client_blocks_non_allowlisted_host() -> None:
    client = ResilientHttpClient()
    with pytest.raises(ProviderResponseError, match="non-allowlisted"):
        await client.get_json("https://example.com/arbitrary")


@pytest.mark.anyio
async def test_http_client_retries_timeout_and_raises() -> None:
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("timed out", request=request)

    client = ResilientHttpClient(
        timeout_seconds=1.0,
        max_retries=2,
        backoff_seconds=0.01,
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(ProviderTimeoutError):
        await client.get_json("https://api.open-meteo.com/v1/forecast")
    assert attempts == 3


@pytest.mark.anyio
async def test_http_client_handles_rate_limit_429() -> None:
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(429, headers={"Retry-After": "0.01"})

    client = ResilientHttpClient(
        max_retries=1,
        backoff_seconds=0.01,
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(ProviderRateLimitError):
        await client.get_json("https://air-quality-api.open-meteo.com/v1/air-quality")
    assert attempts == 2


def test_environment_service_stale_cache_and_demo_fallback() -> None:
    should_fail = False

    def handler(request: httpx.Request) -> httpx.Response:
        if should_fail:
            return httpx.Response(503)
        if request.url.host == "api.open-meteo.com":
            return httpx.Response(
                200,
                json={
                    "latitude": 22.57,
                    "longitude": 88.36,
                    "utc_offset_seconds": 19800,
                    "current": {
                        "time": "2026-11-28T20:15",
                        "temperature_2m": 24.0,
                        "relative_humidity_2m": 65,
                        "wind_speed_10m": 10.0,
                        "weather_code": 1,
                        "uv_index": 2.0,
                    },
                },
            )
        return httpx.Response(503)

    cfg = Settings(
        env_cache_ttl_seconds=30,
        env_stale_ttl_seconds=300,
        provider_max_retries=0,
        enable_demo_fallback=True,
    )
    svc = EnvironmentService(cfg, transport=httpx.MockTransport(handler))
    test_app = create_app(cfg)
    test_app.dependency_overrides[get_environment_service] = lambda: svc
    client = TestClient(test_app)

    # 1. Model weather populates cache cleanly without falsely claiming physical sensor live status
    r1 = client.get("/api/v1/weather/current", params={"city": "Kolkata"})
    assert r1.status_code == 200
    w1 = CurrentWeatherResponse.model_validate(r1.json())
    assert w1.metadata.is_live is False
    assert w1.metadata.is_estimated is True
    assert w1.metadata.data_mode == "estimated"
    assert w1.metadata.data_type == "model_estimate"
    assert w1.metadata.freshness == "fresh"
    assert w1.metadata.cache_hit is False

    # 2. Second call uses fresh cache
    r2 = client.get("/api/v1/weather/current", params={"city": "Kolkata"})
    assert r2.json()["metadata"]["cache_hit"] is True

    # 3. Simulate cache TTL elapsed -> stale cache served on provider failure
    should_fail = True
    entry = svc.weather_cache._entries["kolkata"]
    svc.weather_cache._entries["kolkata"] = type(entry)(
        value=entry.value,
        stored_at=entry.stored_at - timedelta(seconds=60),
        expires_at=datetime.now(UTC) - timedelta(seconds=5),
        stale_until=datetime.now(UTC) + timedelta(seconds=200),
    )
    r3 = client.get("/api/v1/weather/current", params={"city": "Kolkata"})
    assert r3.status_code == 200
    w3 = CurrentWeatherResponse.model_validate(r3.json())
    assert w3.metadata.is_stale is True
    assert w3.metadata.data_mode == "stale"
    assert w3.metadata.freshness == "stale"

    # 4. City with no cache + failing provider -> explicit demonstration fallback for AQI,
    #    and empty non-fabricated points for Map
    r_demo = client.get("/api/v1/aqi/current", params={"city": "Mumbai"})
    assert r_demo.status_code == 200
    demo_aqi = CurrentAQIResponse.model_validate(r_demo.json())
    assert demo_aqi.metadata.is_demo is True
    assert demo_aqi.metadata.data_mode == "demonstration"
    assert demo_aqi.metadata.freshness == "fallback"

    r_map = client.get("/api/v1/aqi/map", params={"city": "Mumbai"})
    assert r_map.status_code == 200
    map_resp = AQIMapResponse.model_validate(r_map.json())
    assert map_resp.total == 0
    assert map_resp.points == []
    assert map_resp.metadata.data_mode == "unavailable"


def test_insufficient_pollutant_data_returns_unavailable_aqi() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "air-quality-api.open-meteo.com":
            return httpx.Response(
                200,
                json={
                    "latitude": 22.6,
                    "longitude": 88.4,
                    "utc_offset_seconds": 19800,
                    "current_units": {"pm2_5": "μg/m³", "ozone": "μg/m³"},
                    "current": {"time": "2026-11-28T19:30", "pm2_5": 40.0, "ozone": 30.0},
                    "hourly_units": {},
                    "hourly": {},
                },
            )
        return httpx.Response(404)

    cfg = Settings(provider_max_retries=0)
    svc = EnvironmentService(cfg, transport=httpx.MockTransport(handler))
    test_app = create_app(cfg)
    test_app.dependency_overrides[get_environment_service] = lambda: svc
    client = TestClient(test_app)

    resp = client.get("/api/v1/aqi/current", params={"city": "Kolkata"})
    assert resp.status_code == 200
    parsed = CurrentAQIResponse.model_validate(resp.json())
    assert parsed.aqi is None
    assert parsed.aqi_available is False
    assert parsed.status == "Unavailable"


def test_rolling_capture_below_16_hours_does_not_leak_instantaneous_snapshot() -> None:
    hours = [f"2026-11-28T{h:02d}:00" for h in range(24)]
    # Only 10 hours valid (< 16 required) for PM2.5 and PM10 -> AQI must be unavailable
    sparse_pm = [45.0] * 10 + [None] * 14

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "air-quality-api.open-meteo.com":
            return httpx.Response(
                200,
                json={
                    "latitude": 22.6,
                    "longitude": 88.4,
                    "utc_offset_seconds": 19800,
                    "current_units": {
                        "pm2_5": "μg/m³",
                        "pm10": "μg/m³",
                        "nitrogen_dioxide": "μg/m³",
                        "ozone": "μg/m³",
                        "carbon_monoxide": "μg/m³",
                        "sulphur_dioxide": "μg/m³",
                    },
                    "current": {
                        "time": "2026-11-28T23:00",
                        "pm2_5": 99.0,
                        "pm10": 150.0,
                        "nitrogen_dioxide": 30.0,
                        "ozone": 40.0,
                        "carbon_monoxide": 900.0,
                        "sulphur_dioxide": 10.0,
                    },
                    "hourly_units": {
                        "time": "iso8601",
                        "pm2_5": "μg/m³",
                        "pm10": "μg/m³",
                        "nitrogen_dioxide": "μg/m³",
                        "ozone": "μg/m³",
                        "carbon_monoxide": "μg/m³",
                        "sulphur_dioxide": "μg/m³",
                    },
                    "hourly": {
                        "time": hours,
                        "pm2_5": sparse_pm,
                        "pm10": sparse_pm,
                        "nitrogen_dioxide": [30.0] * 24,
                        "ozone": [40.0] * 24,
                        "carbon_monoxide": [900.0] * 24,
                        "sulphur_dioxide": [10.0] * 24,
                    },
                },
            )
        return httpx.Response(404)

    cfg = Settings(provider_max_retries=0)
    svc = EnvironmentService(cfg, transport=httpx.MockTransport(handler))
    test_app = create_app(cfg)
    test_app.dependency_overrides[get_environment_service] = lambda: svc
    client = TestClient(test_app)

    resp = client.get("/api/v1/aqi/current", params={"city": "Kolkata"})
    assert resp.status_code == 200
    parsed = CurrentAQIResponse.model_validate(resp.json())
    assert parsed.aqi is None
    assert parsed.aqi_available is False
    assert parsed.status == "Unavailable"
    pm25_entry = next(p for p in parsed.pollutants if p.name == "PM2.5")
    assert pm25_entry.value is None


def test_cpcb_provider_parsing_and_prioritization() -> None:
    records: list[dict[str, Any]] = [
        {
            "station": "Rabindra Bharati University, Kolkata - WBPCB",
            "city": "Kolkata",
            "state": "West Bengal",
            "latitude": "22.6278",
            "longitude": "88.3804",
            "last_update": "28-11-2026 19:00:00",
            "pollutant_id": "PM2.5",
            "pollutant_avg": "75",
        },
        {
            "station": "Rabindra Bharati University, Kolkata - WBPCB",
            "city": "Kolkata",
            "state": "West Bengal",
            "latitude": "22.6278",
            "longitude": "88.3804",
            "last_update": "28-11-2026 19:00:00",
            "pollutant_id": "PM10",
            "pollutant_avg": "140",
        },
        {
            "station": "Rabindra Bharati University, Kolkata - WBPCB",
            "city": "Kolkata",
            "state": "West Bengal",
            "latitude": "22.6278",
            "longitude": "88.3804",
            "last_update": "28-11-2026 19:00:00",
            "pollutant_id": "NO2",
            "pollutant_avg": "45",
        },
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "api.data.gov.in":
            return httpx.Response(200, json={"records": records})
        return httpx.Response(503)

    cfg = Settings(aqi_api_key="test-cpcb-key-value", provider_max_retries=0)
    svc = EnvironmentService(cfg, transport=httpx.MockTransport(handler))
    test_app = create_app(cfg)
    test_app.dependency_overrides[get_environment_service] = lambda: svc
    client = TestClient(test_app)

    resp = client.get("/api/v1/aqi/current", params={"city": "Kolkata"})
    assert resp.status_code == 200
    parsed = CurrentAQIResponse.model_validate(resp.json())
    assert parsed.metadata.data_mode == "live"
    assert parsed.metadata.data_type == "measured_station"
    assert parsed.metadata.source == CPCBDataGovProvider.SOURCE_NAME
    assert parsed.aqi == 149  # PM2.5=75 -> (200-101)/(90-61)*(75-61)+101 = 148.79 -> 149

    map_resp = AQIMapResponse.model_validate(
        client.get("/api/v1/aqi/map", params={"city": "Kolkata"}).json()
    )
    assert map_resp.total == 1
    assert map_resp.points[0].point_type == "measured_station"
    assert map_resp.points[0].name == "Rabindra Bharati University, Kolkata - WBPCB"


@pytest.mark.anyio
async def test_http_client_malformed_json_5xx_4xx_and_cancellation() -> None:
    # 1. Malformed JSON raises ProviderResponseError
    bad_json_client = ResilientHttpClient(
        max_retries=0,
        transport=httpx.MockTransport(lambda req: httpx.Response(200, content=b"{bad json")),
    )
    with pytest.raises(ProviderResponseError, match="Invalid JSON"):
        await bad_json_client.get_json("https://api.open-meteo.com/v1/forecast")

    # 2. HTTP 502 retries then fails; HTTP 400 fails immediately without retry
    attempts_5xx = 0

    def handler_5xx(req: httpx.Request) -> httpx.Response:
        nonlocal attempts_5xx
        attempts_5xx += 1
        return httpx.Response(502)

    client_5xx = ResilientHttpClient(
        max_retries=1,
        backoff_seconds=0.01,
        transport=httpx.MockTransport(handler_5xx),
    )
    with pytest.raises(ProviderResponseError, match="HTTP 502"):
        await client_5xx.get_json("https://api.open-meteo.com/v1/forecast")
    assert attempts_5xx == 2

    attempts_400 = 0

    def handler_400(req: httpx.Request) -> httpx.Response:
        nonlocal attempts_400
        attempts_400 += 1
        return httpx.Response(400)

    client_400 = ResilientHttpClient(
        max_retries=2,
        backoff_seconds=0.01,
        transport=httpx.MockTransport(handler_400),
    )
    with pytest.raises(ProviderResponseError, match="HTTP 400"):
        await client_400.get_json("https://api.open-meteo.com/v1/forecast")
    assert attempts_400 == 1

    # 3. Content-Length header exceeding limit rejects immediately
    cl_client = ResilientHttpClient(
        max_retries=0,
        max_response_bytes=128,
        transport=httpx.MockTransport(
            lambda req: httpx.Response(200, headers={"Content-Length": "4096"}, content=b"{}")
        ),
    )
    with pytest.raises(ProviderResponseError, match="exceeds maximum allowed size"):
        await cl_client.get_json("https://api.open-meteo.com/v1/forecast")

    # 4. Non-numeric Retry-After on 429 still raises ProviderRateLimitError cleanly
    rl_client = ResilientHttpClient(
        max_retries=1,
        backoff_seconds=0.01,
        transport=httpx.MockTransport(
            lambda req: httpx.Response(429, headers={"Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT"})
        ),
    )
    with pytest.raises(ProviderRateLimitError):
        await rl_client.get_json("https://api.open-meteo.com/v1/forecast")

    # 5. asyncio.CancelledError propagates without being swallowed or retried
    import asyncio

    def cancel_handler(req: httpx.Request) -> httpx.Response:
        raise asyncio.CancelledError()

    cancel_client = ResilientHttpClient(
        max_retries=2,
        transport=httpx.MockTransport(cancel_handler),
    )
    with pytest.raises(asyncio.CancelledError):
        await cancel_client.get_json("https://api.open-meteo.com/v1/forecast")


@pytest.mark.anyio
async def test_provider_missing_fields_invalid_records_and_disabled_demo_fallback() -> None:
    from app.providers.open_meteo import OpenMeteoGeocodingProvider, OpenMeteoWeatherProvider

    # Geocoding missing/empty results & invalid coords
    geo_empty = OpenMeteoGeocodingProvider(
        ResilientHttpClient(
            max_retries=0,
            transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"results": []})),
        ),
        "https://geocoding-api.open-meteo.com/v1/search",
    )
    assert await geo_empty.search_city("Nowhere") is None

    geo_bad_coords = OpenMeteoGeocodingProvider(
        ResilientHttpClient(
            max_retries=0,
            transport=httpx.MockTransport(
                lambda req: httpx.Response(200, json={"results": [{"name": "X", "latitude": 120.0, "longitude": 88.0}]})
            ),
        ),
        "https://geocoding-api.open-meteo.com/v1/search",
    )
    assert await geo_bad_coords.search_city("X") is None

    # Weather missing 'current' object raises ProviderResponseError; empty 'current' returns Unavailable
    weather = OpenMeteoWeatherProvider(
        ResilientHttpClient(), "https://api.open-meteo.com/v1/forecast"
    )
    with pytest.raises(ProviderResponseError, match="missing 'current' object"):
        weather.parse_weather_payload({"latitude": 22.57, "longitude": 88.36})

    parsed_empty = weather.parse_weather_payload(
        {"latitude": 22.57, "longitude": 88.36, "current": {}}
    )
    assert parsed_empty.temperature_c is None
    assert parsed_empty.condition == "Unavailable"
    with pytest.raises(ProviderResponseError, match="Invalid timestamp"):
        weather.parse_weather_payload(
            {"latitude": 22.57, "longitude": 88.36, "current": {"time": "bad-time"}}
        )

    # CPCB provider skips NA, negative, bad coords, and unknown pollutants cleanly
    cpcb = CPCBDataGovProvider(
        ResilientHttpClient(),
        "https://api.data.gov.in/resource/test",
        api_key="test-cpcb-key",
    )
    parsed_stations = cpcb.parse_station_records(
        [
            {"station": "Bad Coords", "latitude": "999", "longitude": "88.3", "pollutant_id": "PM2.5", "pollutant_avg": "50"},
            {"station": "NA Row", "latitude": "22.57", "longitude": "88.36", "pollutant_id": "PM2.5", "pollutant_avg": "NA"},
            {"station": "Valid", "latitude": "22.57", "longitude": "88.36", "last_update": "bad-date", "pollutant_id": "PM2.5", "pollutant_avg": "45"},
            {"station": "Valid", "latitude": "22.57", "longitude": "88.36", "last_update": "2026-11-28 19:00:00", "pollutant_id": "PM10", "pollutant_avg": "80"},
            {"station": "Valid", "latitude": "22.57", "longitude": "88.36", "last_update": "2026-11-28 19:00:00", "pollutant_id": "OZONE", "pollutant_avg": "50"},
        ],
        city_name="Kolkata",
    )
    assert len(parsed_stations) == 1
    assert parsed_stations[0].aqi_result.aqi == 80
    assert parsed_stations[0].observed_at is not None

    # When enable_demo_fallback=False and providers fail, unavailable data is NEVER represented as 0 pollution or fresh
    svc = EnvironmentService(
        Settings(enable_live_providers=True, enable_demo_fallback=False, provider_max_retries=0),
        transport=httpx.MockTransport(lambda req: httpx.Response(503)),
    )
    unavail_aqi = await svc.get_current_aqi("Kolkata")
    assert unavail_aqi.aqi is None
    assert unavail_aqi.aqi_available is False
    assert unavail_aqi.status == "Unavailable"
    assert unavail_aqi.metadata.data_mode == "unavailable"
    assert unavail_aqi.metadata.is_demo is False
    assert unavail_aqi.metadata.is_live is False
    assert all(p.value is None for p in unavail_aqi.pollutants)

    unavail_weather = await svc.get_current_weather("Kolkata")
    assert unavail_weather.temperature_c is None
    assert unavail_weather.condition == "Unavailable"
    assert unavail_weather.metadata.data_mode == "unavailable"
