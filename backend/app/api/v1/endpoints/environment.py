from fastapi import APIRouter, Depends, Query, Request

from app.schemas.common import ErrorResponse
from app.schemas.environment import (
    AQIForecastResponse,
    AQIMapResponse,
    CurrentAQIResponse,
    CurrentWeatherResponse,
    LocationsResponse,
)
from app.services.environment_service import EnvironmentService, get_environment_service

router = APIRouter(tags=["Environment"])


def _resolve_client_key(request: Request) -> str:
    """Use direct peer host only; never trust unvalidated forwarding headers."""
    if request.client and request.client.host:
        return request.client.host
    return "local"


@router.get(
    "/locations",
    response_model=LocationsResponse,
    responses={429: {"model": ErrorResponse}},
    summary="List supported monitoring cities with verified coordinates",
)
async def list_locations(
    request: Request,
    service: EnvironmentService = Depends(get_environment_service),
) -> LocationsResponse:
    return await service.get_locations(client_key=_resolve_client_key(request))


@router.get(
    "/aqi/current",
    response_model=CurrentAQIResponse,
    responses={
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Get current India CPCB AQI for a city",
)
async def current_aqi(
    request: Request,
    city: str = Query(default="Kolkata", min_length=1, max_length=80),
    service: EnvironmentService = Depends(get_environment_service),
) -> CurrentAQIResponse:
    return await service.get_current_aqi(city=city, client_key=_resolve_client_key(request))


@router.get(
    "/aqi/forecast",
    response_model=AQIForecastResponse,
    responses={
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Get hourly and 5-day AQI forecast for a city",
)
async def aqi_forecast(
    request: Request,
    city: str = Query(default="Kolkata", min_length=1, max_length=80),
    hours: int = Query(default=12, ge=1, le=24),
    service: EnvironmentService = Depends(get_environment_service),
) -> AQIForecastResponse:
    return await service.get_aqi_forecast(
        city=city,
        hours=hours,
        client_key=_resolve_client_key(request),
    )


@router.get(
    "/weather/current",
    response_model=CurrentWeatherResponse,
    responses={
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Get current weather metrics for a city",
)
async def current_weather(
    request: Request,
    city: str = Query(default="Kolkata", min_length=1, max_length=80),
    service: EnvironmentService = Depends(get_environment_service),
) -> CurrentWeatherResponse:
    return await service.get_current_weather(
        city=city,
        client_key=_resolve_client_key(request),
    )


@router.get(
    "/aqi/map",
    response_model=AQIMapResponse,
    responses={
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Get genuine monitoring station or model-grid AQI points for a city",
)
async def aqi_map(
    request: Request,
    city: str = Query(default="Kolkata", min_length=1, max_length=80),
    service: EnvironmentService = Depends(get_environment_service),
) -> AQIMapResponse:
    return await service.get_aqi_map(city=city, client_key=_resolve_client_key(request))
