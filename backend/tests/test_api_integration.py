from __future__ import annotations

import socket
import threading
import time
from typing import Any

import httpx
import pytest
import uvicorn
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.schemas.assistant import AssistantChatResponse, AssistantInsightResponse
from app.schemas.environment import (
    AQIForecastResponse,
    AQIMapResponse,
    CurrentAQIResponse,
    CurrentWeatherResponse,
    LocationsResponse,
)
from app.schemas.health import HealthResponse


def _build_demo_client() -> TestClient:
    cfg = Settings(
        app_env="development",
        enable_live_providers=False,
        gemini_api_key=None,
        _env_file=None,
    )
    return TestClient(create_app(cfg))


def test_all_api_endpoints_success_and_error_contracts() -> None:
    client = _build_demo_client()

    # Health & readiness + security headers
    h = client.get("/api/v1/health")
    assert h.status_code == 200
    assert h.headers["x-content-type-options"] == "nosniff"
    assert h.headers["x-frame-options"] == "DENY"
    assert "default-src 'none'" in h.headers["content-security-policy"]
    HealthResponse.model_validate(h.json())

    rdy = client.get("/api/v1/ready")
    assert rdy.status_code == 200
    assert rdy.json()["readiness"] == "ready"

    # Locations
    locs = client.get("/api/v1/locations")
    assert locs.status_code == 200
    assert LocationsResponse.model_validate(locs.json()).total == 8

    # Current AQI, Forecast, Weather, Map
    aqi = client.get("/api/v1/aqi/current", params={"city": "Kolkata"})
    assert aqi.status_code == 200
    CurrentAQIResponse.model_validate(aqi.json())

    fc = client.get("/api/v1/aqi/forecast", params={"city": "Delhi", "hours": 12})
    assert fc.status_code == 200
    AQIForecastResponse.model_validate(fc.json())

    wx = client.get("/api/v1/weather/current", params={"city": "Mumbai"})
    assert wx.status_code == 200
    CurrentWeatherResponse.model_validate(wx.json())

    mp = client.get("/api/v1/aqi/map", params={"city": "Bengaluru"})
    assert mp.status_code == 200
    AQIMapResponse.model_validate(mp.json())

    # Assistant Chat & Insight
    chat = client.post(
        "/api/v1/assistant/chat",
        json={"message": "How is Kolkata AQI today?", "city": "Kolkata"},
    )
    assert chat.status_code == 200
    AssistantChatResponse.model_validate(chat.json())

    insight = client.get("/api/v1/assistant/insight", params={"city": "Kolkata"})
    assert insight.status_code == 200
    AssistantInsightResponse.model_validate(insight.json())

    # Invalid query params & malformed request bodies
    assert client.get("/api/v1/aqi/forecast", params={"city": "Kolkata", "hours": 0}).status_code == 422
    assert client.get("/api/v1/weather/current", params={"city": "Atlantis"}).status_code == 404
    assert client.get("/api/v1/aqi/map", params={"city": "<script>"}).status_code == 422
    assert client.get("/api/v1/assistant/insight", params={"city": "UnknownCity"}).status_code == 404

    malformed = client.post(
        "/api/v1/assistant/chat",
        headers={"Content-Type": "application/json"},
        content=b"{not-valid-json",
    )
    assert malformed.status_code == 422
    assert malformed.json()["error"]["code"] == "VALIDATION_ERROR"

    # Method not allowed
    bad_method = client.post("/api/v1/locations")
    assert bad_method.status_code == 405
    assert bad_method.json()["error"]["code"] == "METHOD_NOT_ALLOWED"


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def test_real_uvicorn_server_integration() -> None:
    port = _find_free_port()
    cfg = Settings(
        app_env="development",
        enable_live_providers=False,
        gemini_api_key=None,
        _env_file=None,
    )
    app = create_app(cfg)
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error")
    server = uvicorn.Server(config)

    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    base_url = f"http://127.0.0.1:{port}"
    try:
        ready = False
        for _ in range(50):
            try:
                res = httpx.get(f"{base_url}/api/v1/ready", timeout=1.0)
                if res.status_code == 200:
                    ready = True
                    break
            except httpx.HTTPError:
                time.sleep(0.1)
        assert ready, "Uvicorn server did not become ready in time"

        with httpx.Client(base_url=base_url, timeout=5.0) as client:
            health = client.get("/api/v1/health", headers={"Origin": "http://127.0.0.1:4173"})
            assert health.status_code == 200
            assert health.headers["access-control-allow-origin"] == "http://127.0.0.1:4173"
            assert health.headers["x-frame-options"] == "DENY"
            HealthResponse.model_validate(health.json())

            locs = client.get("/api/v1/locations")
            assert locs.status_code == 200
            assert LocationsResponse.model_validate(locs.json()).total == 8

            aqi = client.get("/api/v1/aqi/current", params={"city": "Kolkata"})
            assert aqi.status_code == 200
            CurrentAQIResponse.model_validate(aqi.json())

            chat = client.post(
                "/api/v1/assistant/chat",
                json={"message": "What is the current AQI in Kolkata?", "city": "Kolkata"},
            )
            assert chat.status_code == 200
            parsed_chat = AssistantChatResponse.model_validate(chat.json())
            assert parsed_chat.is_fallback is True
            assert parsed_chat.city == "Kolkata"

            invalid = client.get("/api/v1/aqi/forecast", params={"city": "Kolkata", "hours": 99})
            assert invalid.status_code == 422
            assert invalid.json()["error"]["code"] == "VALIDATION_ERROR"

            preflight = client.options(
                "/api/v1/assistant/chat",
                headers={
                    "Origin": "http://127.0.0.1:4173",
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "Content-Type",
                },
            )
            assert preflight.status_code == 200
            assert preflight.headers["access-control-allow-origin"] == "http://127.0.0.1:4173"
    finally:
        server.should_exit = True
        thread.join(timeout=5.0)
