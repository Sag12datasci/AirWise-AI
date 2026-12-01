from fastapi import APIRouter, Depends, Query, Request

from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantInsightResponse,
)
from app.schemas.common import ErrorResponse
from app.services.assistant_service import AssistantService, get_assistant_service

router = APIRouter(prefix="/assistant", tags=["Assistant"])


def _resolve_client_key(request: Request) -> str:
    """Use direct peer host only; never trust unvalidated forwarding headers."""
    if request.client and request.client.host:
        return request.client.host
    return "local"


@router.post(
    "/chat",
    response_model=AssistantChatResponse,
    responses={
        404: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Generate a context-aware environmental assistant reply",
)
async def assistant_chat(
    request: Request,
    payload: AssistantChatRequest,
    service: AssistantService = Depends(get_assistant_service),
) -> AssistantChatResponse:
    return await service.chat(payload, client_key=_resolve_client_key(request))


@router.get(
    "/insight",
    response_model=AssistantInsightResponse,
    responses={
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Get cached or generated contextual dashboard air quality insight",
)
async def assistant_insight(
    request: Request,
    city: str = Query(default="Kolkata", min_length=1, max_length=80),
    refresh: bool = Query(default=False),
    service: AssistantService = Depends(get_assistant_service),
) -> AssistantInsightResponse:
    return await service.get_insight(
        city=city,
        refresh=refresh,
        client_key=_resolve_client_key(request),
    )
