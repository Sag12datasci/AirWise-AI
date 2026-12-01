from __future__ import annotations

import json
from typing import Any

import httpx
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.schemas.environment import (
    AQIForecastResponse,
    AQIMapResponse,
    CurrentAQIResponse,
    CurrentWeatherResponse,
    LocationsResponse,
)
from app.services.environment_service import EnvironmentService
from app.api.v1.endpoints.environment import get_environment_service


def _build_mock_open_meteo_transport() -> httpx.MockTransport:
    hours = [f"2026-11-27T{h:02d}:00" for h in range(24)] + [
        f"2026-11-28T{h:02d}:00" for h in range(24)
    ] + [
        f"2026-11-29T{h:02d}:00" for h in range(24)
    ] + [
        f"2026-11-30T{h:02d}:00" for h in range(24)
    ] + [
        f"2026-12-01T{h:02d}:00" for h in range(24)
    ] + [
        f"2026-12-02T{h:02d}:00" for h in range(24)
    ]

    def _aq_item(lat: float, lon: float, pm25: float, pm10: float) -> dict[str, Any]:
        n = len(hours)
        return {
            "latitude": round(lat, 2),
            "longitude": round(lon, 2),
            "utc_offset_seconds": 19800,
            "current_units": {
                "time": "iso8601",
                "pm10": "μg/m³",
                "pm2_5": "μg/m³",
                "carbon_monoxide": "μg/m³",
                "nitrogen_dioxide": "μg/m³",
                "sulphur_dioxide": "μg/m³",
                "ozone": "μg/m³",
                "uv_index": "",
            },
            "current": {
                "time": "2026-11-28T19:30",
                "pm10": pm10,
                "pm2_5": pm25,
                "carbon_monoxide": 1200.0,
                "nitrogen_dioxide": 35.0,
                "sulphur_dioxide": 14.0,
                "ozone": 48.0,
                "uv_index": 0.0,
            },
            "hourly_units": {
                "time": "iso8601",
                "pm10": "μg/m³",
                "pm2_5": "μg/m³",
                "carbon_monoxide": "μg/m³",
                "nitrogen_dioxide": "μg/m³",
                "sulphur_dioxide": "μg/m³",
                "ozone": "μg/m³",
                "uv_index": "",
            },
            "hourly": {
                "time": hours,
                "pm10": [pm10] * n,
                "pm2_5": [pm25] * n,
                "carbon_monoxide": [1200.0] * n,
                "nitrogen_dioxide": [35.0] * n,
                "sulphur_dioxide": [14.0] * n,
                "ozone": [48.0] * n,
                "uv_index": [2.0] * n,
            },
        }

    def handler(request: httpx.Request) -> httpx.Response:
        host = request.url.host
        if host == "geocoding-api.open-meteo.com":
            name = request.url.params.get("name", "Kolkata")
            coords = {
                "Kolkata": (22.5726, 88.3639, "West Bengal"),
                "Delhi": (28.6139, 77.2090, "Delhi"),
                "Mumbai": (19.0760, 72.8777, "Maharashtra"),
                "Bengaluru": (12.9716, 77.5946, "Karnataka"),
                "Chennai": (13.0827, 80.2707, "Tamil Nadu"),
                "Hyderabad": (17.3850, 78.4867, "Telangana"),
                "Pune": (18.5204, 73.8567, "Maharashtra"),
                "Ahmedabad": (23.0225, 72.5714, "Gujarat"),
            }.get(name, (22.5726, 88.3639, "West Bengal"))
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "name": name,
                            "country": "India",
                            "country_code": "IN",
                            "latitude": coords[0],
                            "longitude": coords[1],
                            "elevation": 11.0,
                            "timezone": "Asia/Kolkata",
                            "admin1": coords[2],
                        }
                    ]
                },
            )

        if host == "air-quality-api.open-meteo.com":
            lats = [float(x) for x in request.url.params.get("latitude", "22.5726").split(",")]
            lons = [float(x) for x in request.url.params.get("longitude", "88.3639").split(",")]
            if len(lats) == 1:
                # Delhi higher AQI (~212 -> Poor), others Satisfactory (~75)
                is_delhi = abs(lats[0] - 28.6139) < 0.5
                payload = _aq_item(
                    lats[0],
                    lons[0],
                    pm25=96.0 if is_delhi else 45.0,
                    pm10=180.0 if is_delhi else 65.0,
                )
                return httpx.Response(200, json=payload)

            items = [
                _aq_item(lat, lon, pm25=45.0 + idx * 5, pm10=65.0 + idx * 5)
                for idx, (lat, lon) in enumerate(zip(lats, lons))
            ]
            return httpx.Response(200, json=items)

        if host == "api.open-meteo.com":
            return httpx.Response(
                200,
                json={
                    "latitude": 22.57,
                    "longitude": 88.36,
                    "utc_offset_seconds": 19800,
                    "current": {
                        "time": "2026-11-28T20:15",
                        "temperature_2m": 25.4,
                        "relative_humidity_2m": 68,
                        "wind_speed_10m": 9.2,
                        "weather_code": 2,
                        "uv_index": 1.5,
                    },
                },
            )

        return httpx.Response(404, json={"error": "unexpected host"})

    return httpx.MockTransport(handler)


def _create_mocked_client(settings: Settings | None = None) -> TestClient:
    cfg = settings or Settings(provider_retry_backoff_seconds=0.05)
    test_app = create_app(cfg)
    svc = EnvironmentService(cfg, transport=_build_mock_open_meteo_transport())
    test_app.dependency_overrides[get_environment_service] = lambda: svc
    return TestClient(test_app)


def test_locations_endpoint_returns_eight_indian_cities() -> None:
    client = _create_mocked_client()
    response = client.get("/api/v1/locations")

    assert response.status_code == 200
    parsed = LocationsResponse.model_validate(response.json())
    assert parsed.total == 8
    assert parsed.metadata.is_demo is False
    assert parsed.metadata.source == "Open-Meteo Geocoding API"
    names = {item.name for item in parsed.locations}
    assert {"Kolkata", "Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad", "Pune", "Ahmedabad"} == names


def test_current_aqi_open_meteo_cpcb_calculation() -> None:
    client = _create_mocked_client()
    response = client.get("/api/v1/aqi/current", params={"city": "Kolkata"})

    assert response.status_code == 200
    parsed = CurrentAQIResponse.model_validate(response.json())
    assert parsed.city == "Kolkata"
    assert parsed.aqi == 75
    assert parsed.status == "Satisfactory"
    assert parsed.dominant_pollutant == "PM2.5"
    assert parsed.aqi_available is True
    assert parsed.metadata.is_estimated is True
    assert parsed.metadata.is_demo is False
    assert parsed.metadata.data_mode == "estimated"
    assert parsed.metadata.data_type == "model_estimate"
    assert parsed.metadata.aqi_standard == "India CPCB"
    co = next(p for p in parsed.pollutants if p.name == "CO")
    assert co.unit == "mg/m³"
    assert co.value == 1.2


def test_current_aqi_delhi_and_city_alias() -> None:
    client = _create_mocked_client()
    delhi_resp = client.get("/api/v1/aqi/current", params={"city": "Delhi"})
    assert delhi_resp.status_code == 200
    delhi = CurrentAQIResponse.model_validate(delhi_resp.json())
    assert delhi.city == "Delhi"
    assert delhi.status == "Poor"
    assert delhi.aqi == 218

    blr_resp = client.get("/api/v1/aqi/current", params={"city": "Bangalore"})
    assert blr_resp.status_code == 200
    assert blr_resp.json()["city"] == "Bengaluru"


def test_current_aqi_unknown_city_and_invalid_chars() -> None:
    client = _create_mocked_client()
    unknown = client.get("/api/v1/aqi/current", params={"city": "Atlantis"})
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "NOT_FOUND"

    bad_chars = client.get("/api/v1/aqi/current", params={"city": "https://evil.example"})
    assert bad_chars.status_code == 422


def test_aqi_forecast_valid_and_invalid_hours() -> None:
    client = _create_mocked_client()
    ok_resp = client.get("/api/v1/aqi/forecast", params={"city": "Kolkata", "hours": 6})
    assert ok_resp.status_code == 200
    parsed = AQIForecastResponse.model_validate(ok_resp.json())
    assert len(parsed.hourly) == 6
    assert len(parsed.daily) == 5
    assert parsed.daily[0].day == "Today"
    assert parsed.metadata.is_demo is False
    assert parsed.metadata.data_mode == "forecast"
    assert parsed.metadata.data_type == "model_forecast"

    bad_resp = client.get("/api/v1/aqi/forecast", params={"city": "Kolkata", "hours": 48})
    assert bad_resp.status_code == 422
    assert bad_resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_current_weather_returns_live_open_meteo_payload() -> None:
    client = _create_mocked_client()
    response = client.get("/api/v1/weather/current", params={"city": "Mumbai"})

    assert response.status_code == 200
    parsed = CurrentWeatherResponse.model_validate(response.json())
    assert parsed.city == "Mumbai"
    assert parsed.temperature_c == 25.4
    assert parsed.humidity_percent == 68
    assert parsed.wind_speed_kmh == 9.2
    assert parsed.uv_index == 1.5
    assert parsed.condition == "Partly cloudy"
    assert "Demo" not in parsed.condition
    assert parsed.metadata.is_demo is False
    assert parsed.metadata.is_live is False
    assert parsed.metadata.is_estimated is True
    assert parsed.metadata.data_mode == "estimated"
    assert parsed.metadata.data_type == "model_estimate"
    assert parsed.metadata.freshness == "fresh"
    assert parsed.metadata.source == "Open-Meteo Weather Forecast API"


def test_aqi_map_returns_genuine_model_grid_points() -> None:
    client = _create_mocked_client()
    response = client.get("/api/v1/aqi/map", params={"city": "Kolkata"})

    assert response.status_code == 200
    parsed = AQIMapResponse.model_validate(response.json())
    assert parsed.city == "Kolkata"
    assert parsed.total == 5
    assert all(pt.point_type == "model_grid" for pt in parsed.points)
    assert parsed.metadata.data_type == "model_grid"
    assert parsed.metadata.is_demo is False
