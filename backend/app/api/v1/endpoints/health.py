from datetime import UTC, datetime

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse, IntegrationStatus
from app.services.assistant_service import AssistantService, get_assistant_service

router = APIRouter(tags=["Health"])


def _build_health_response(
    settings: Settings,
    assistant_service: AssistantService,
) -> HealthResponse:
    if settings.enable_live_providers:
        aqi_provider = (
            "cpcb+open-meteo-air-quality"
            if settings.active_cpcb_api_key
            else "open-meteo-air-quality"
        )
        weather_provider = "open-meteo-weather"
        geocoding_provider = "open-meteo-geocoding"
        is_demo_mode = False
    else:
        aqi_provider = "demonstration"
        weather_provider = "demonstration"
        geocoding_provider = "catalog-only"
        is_demo_mode = True

    ai_status = assistant_service.get_ai_status()
    ai_provider = (
        assistant_service.gemini_provider.PROVIDER_NAME
        if ai_status.available
        else assistant_service.FALLBACK_PROVIDER_NAME
    )

    return HealthResponse(
        status="ok",
        readiness="ready",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        timestamp=datetime.now(UTC),
        is_demo_mode=is_demo_mode,
        integrations=IntegrationStatus(
            aqi_provider=aqi_provider,
            weather_provider=weather_provider,
            geocoding_provider=geocoding_provider,
            ai_provider=ai_provider,
            ai_configured=ai_status.configured,
            ai_available=ai_status.available,
            ai_mode=ai_status.mode,
            ai_model=ai_status.model if ai_status.configured else None,
            ai_status_reason=ai_status.reason,
        ),
    )


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health status",
)
def health_check(
    settings: Settings = Depends(get_settings),
    assistant_service: AssistantService = Depends(get_assistant_service),
) -> HealthResponse:
    """Return service liveness, configuration state, and integration mode."""
    return _build_health_response(settings, assistant_service)


@router.get(
    "/ready",
    response_model=HealthResponse,
    summary="Service readiness status",
)
def readiness_check(
    settings: Settings = Depends(get_settings),
    assistant_service: AssistantService = Depends(get_assistant_service),
) -> HealthResponse:
    """Return service readiness for accepting API traffic."""
    return _build_health_response(settings, assistant_service)
