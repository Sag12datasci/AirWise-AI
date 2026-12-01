from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.schemas.health import HealthResponse


def test_health_endpoint_reports_configured_generative_ai_without_leaking_key() -> None:
    cfg = Settings(
        enable_live_providers=True,
        gemini_api_key="AIzaFakeTestKeyNotReal1234567890",
        gemini_model="gemini-3.5-flash-lite",
    )
    client = TestClient(create_app(cfg))
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    raw_text = response.text
    assert "AIzaFakeTestKeyNotReal1234567890" not in raw_text

    parsed = HealthResponse.model_validate(response.json())
    assert parsed.status == "ok"
    assert parsed.readiness == "ready"
    assert parsed.is_demo_mode is False
    assert parsed.integrations.aqi_provider == "open-meteo-air-quality"
    assert parsed.integrations.weather_provider == "open-meteo-weather"
    assert parsed.integrations.geocoding_provider == "open-meteo-geocoding"
    assert parsed.integrations.ai_provider == "google-gemini"
    assert parsed.integrations.ai_configured is True
    assert parsed.integrations.ai_available is True
    assert parsed.integrations.ai_mode == "generative"
    assert parsed.integrations.ai_model == "gemini-3.5-flash-lite"


def test_health_endpoint_reports_fallback_mode_when_gemini_unconfigured() -> None:
    cfg = Settings(
        enable_live_providers=False,
        gemini_api_key=None,
    )
    client = TestClient(create_app(cfg))
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    parsed = HealthResponse.model_validate(response.json())
    assert parsed.is_demo_mode is True
    assert parsed.integrations.aqi_provider == "demonstration"
    assert parsed.integrations.weather_provider == "demonstration"
    assert parsed.integrations.ai_provider == "airwise-rule-engine"
    assert parsed.integrations.ai_configured is False
    assert parsed.integrations.ai_available is False
    assert parsed.integrations.ai_mode == "fallback"
    assert parsed.integrations.ai_model is None
    assert "not configured" in (parsed.integrations.ai_status_reason or "").lower()


def test_readiness_endpoint_returns_ready() -> None:
    cfg = Settings(gemini_api_key=None)
    client = TestClient(create_app(cfg))
    response = client.get("/api/v1/ready")

    assert response.status_code == 200
    assert response.json()["readiness"] == "ready"


def test_openapi_docs_available() -> None:
    cfg = Settings(gemini_api_key=None)
    client = TestClient(create_app(cfg))
    response = client.get("/openapi.json")

    assert response.status_code == 200
    paths = response.json()["paths"]
    assert "/api/v1/health" in paths
    assert "/api/v1/aqi/current" in paths
    assert "/api/v1/aqi/forecast" in paths
    assert "/api/v1/aqi/map" in paths
    assert "/api/v1/weather/current" in paths
    assert "/api/v1/locations" in paths
    assert "/api/v1/assistant/chat" in paths
    assert "/api/v1/assistant/insight" in paths
