import logging

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.logging import SecretRedactingFilter
from app.main import create_app


def test_settings_rejects_wildcard_cors_origin() -> None:
    with pytest.raises(ValidationError):
        Settings(cors_origins="*")
    with pytest.raises(ValidationError):
        Settings(app_env="production", production_cors_origins="*")


def test_settings_loads_explicit_cors_origins() -> None:
    settings = Settings(
        cors_origins="http://localhost:5173, http://127.0.0.1:5173"
    )
    assert settings.cors_origin_list == [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]


def test_settings_default_dev_and_separate_production_cors_origins() -> None:
    dev_settings = Settings(app_env="development", _env_file=None)
    assert dev_settings.cors_origin_list == [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]

    dev_with_prod_set = Settings(
        app_env="development",
        production_cors_origins="https://airwise.example.com",
        _env_file=None,
    )
    assert "http://127.0.0.1:4173" in dev_with_prod_set.cors_origin_list
    assert "https://airwise.example.com" not in dev_with_prod_set.cors_origin_list

    prod_settings = Settings(
        app_env="production",
        production_cors_origins="https://airwise.example.com, https://www.airwise.example.com",
        _env_file=None,
    )
    assert prod_settings.cors_origin_list == [
        "https://airwise.example.com",
        "https://www.airwise.example.com",
    ]

    prod_without_override = Settings(app_env="production", _env_file=None)
    assert prod_without_override.cors_origin_list == []


def test_secret_redacting_filter_masks_api_keys() -> None:
    log_filter = SecretRedactingFilter()
    record = logging.LogRecord(
        name="airwise.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Upstream call failed with api_key=supersecret123",
        args=(),
        exc_info=None,
    )
    log_filter.filter(record)
    assert "supersecret123" not in record.msg
    assert "[REDACTED]" in record.msg


def test_request_body_size_limit_returns_413() -> None:
    limited_app = create_app(
        Settings(max_request_body_bytes=1024)
    )
    limited_client = TestClient(limited_app)

    oversized_message = "a" * 2048
    response = limited_client.post(
        "/api/v1/assistant/chat",
        json={"message": oversized_message},
    )

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
)
def test_cors_allows_all_permitted_dev_origins_and_sets_security_headers(
    origin: str,
) -> None:
    client = TestClient(create_app(Settings(app_env="development", _env_file=None)))

    response = client.get(
        "/api/v1/health",
        headers={"Origin": origin},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert "default-src 'none'" in response.headers["content-security-policy"]

    preflight = client.options(
        "/api/v1/assistant/chat",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type, Accept",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize(
    "unauthorized_origin",
    [
        "https://evil.example.com",
        "http://127.0.0.1:9999",
        "http://localhost:3000",
    ],
)
def test_cors_rejects_unauthorized_origins(unauthorized_origin: str) -> None:
    client = TestClient(create_app(Settings(app_env="development", _env_file=None)))

    response = client.get(
        "/api/v1/health",
        headers={"Origin": unauthorized_origin},
    )
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers

    preflight = client.options(
        "/api/v1/assistant/chat",
        headers={
            "Origin": unauthorized_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert preflight.status_code == 400
    assert "access-control-allow-origin" not in preflight.headers


def test_production_cors_uses_production_origins_and_rejects_dev_origins() -> None:
    prod_app = create_app(
        Settings(
            app_env="production",
            production_cors_origins="https://airwise.example.com",
            _env_file=None,
        )
    )
    client = TestClient(prod_app)

    allowed = client.get(
        "/api/v1/health",
        headers={"Origin": "https://airwise.example.com"},
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "https://airwise.example.com"

    rejected_dev = client.get(
        "/api/v1/health",
        headers={"Origin": "http://127.0.0.1:4173"},
    )
    assert rejected_dev.status_code == 200
    assert "access-control-allow-origin" not in rejected_dev.headers
