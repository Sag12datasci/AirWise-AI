from __future__ import annotations

import asyncio
from datetime import UTC, datetime
import hashlib
import logging
from typing import Callable

from fastapi import Depends, HTTPException, Request, status

from app.core.config import Settings, get_settings
from app.providers.gemini import GeminiProvider, GeminiProviderError, GeminiProviderStatus
from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantInsightResponse,
)
from app.services.ai_city import CityResolution, resolve_requested_city
from app.services.ai_context import EnvironmentalContextData, EnvironmentalContextEngine
from app.services.ai_conversation import (
    AIRateLimiter,
    InFlightDeduplicator,
    bound_conversation_history,
    build_gemini_chat_contents,
    build_gemini_insight_contents,
)
from app.services.ai_fallback import (
    build_city_limitation_reply,
    build_fallback_chat_reply,
    build_fallback_insight,
    build_verified_snapshot_markdown,
    should_render_verified_snapshot,
    strip_duplicate_snapshot_prefix,
)
from app.services.ai_instructions import (
    build_chat_system_instruction,
    build_insight_system_instruction,
)
from app.services.ai_safety import minimize_preferences, sanitize_user_input
from app.services.ai_validation import (
    build_safety_notes,
    validate_chat_response,
    validate_insight_response,
)
from app.services.cache import AsyncTTLCache
from app.services.environment_service import EnvironmentService, get_environment_service

logger = logging.getLogger("airwise.assistant")

INSIGHT_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "title": {"type": "STRING"},
        "insight": {"type": "STRING"},
        "recommendations": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
    },
    "required": ["title", "insight", "recommendations"],
}


class AssistantService:
    """Coordinates context retrieval, safety, rate limits, Gemini generation, and fallbacks."""

    FALLBACK_PROVIDER_NAME = "airwise-rule-engine"

    def __init__(
        self,
        settings: Settings,
        environment_service: EnvironmentService,
        *,
        gemini_provider: GeminiProvider | None = None,
    ) -> None:
        self.settings = settings
        self.environment_service = environment_service
        self.context_engine = EnvironmentalContextEngine(environment_service)
        self.gemini_provider = gemini_provider or GeminiProvider(settings)
        self.rate_limiter = AIRateLimiter(
            max_requests=settings.ai_rate_limit_max_requests,
            window_seconds=settings.ai_rate_limit_window_seconds,
        )
        self._semaphore = asyncio.Semaphore(settings.ai_max_concurrent_requests)
        self._deduplicator = InFlightDeduplicator()
        self.insight_cache: AsyncTTLCache[AssistantInsightResponse] = AsyncTTLCache(
            default_ttl_seconds=settings.ai_insight_cache_ttl_seconds,
            stale_ttl_seconds=settings.ai_insight_cache_ttl_seconds * 2,
        )

    def get_ai_status(self) -> GeminiProviderStatus:
        return self.gemini_provider.get_status()

    async def chat(
        self,
        payload: AssistantChatRequest,
        *,
        client_key: str = "local",
    ) -> AssistantChatResponse:
        allowed, retry_after = await self.rate_limiter.check_and_consume(
            f"chat:{client_key}"
        )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many AI assistant requests. Please wait briefly before trying again.",
                headers={"Retry-After": str(retry_after)},
            )

        sanitized_input = sanitize_user_input(
            message=payload.message,
            planned_activity=payload.planned_activity,
            planned_time=payload.planned_time,
            requested_language=payload.language,
        )
        minimized_prefs = minimize_preferences(payload)
        bounded_history = bound_conversation_history(
            payload.history,
            max_turns=self.settings.ai_max_history_turns,
            max_total_chars=max(1000, self.settings.ai_max_input_chars // 2),
        )
        city_resolution = resolve_requested_city(
            message=sanitized_input.message,
            selected_city=payload.city,
            history=bounded_history.turns,
        )
        context_data = await self.context_engine.build_context(city_resolution.resolved_city)

        if city_resolution.status in {"unsupported", "ambiguous"}:
            reply_text, limit_notes = build_city_limitation_reply(
                city_resolution,
                sanitized_input.detected_language,
            )
            return self._build_chat_response(
                reply=reply_text,
                context_data=context_data,
                provider=self.FALLBACK_PROVIDER_NAME,
                model=None,
                is_generative=False,
                is_fallback=True,
                fallback_reason=(
                    "Requested city is outside supported monitoring coverage."
                    if city_resolution.status == "unsupported"
                    else "Multiple cities were mentioned in the request."
                ),
                preferences_shared=False,
                safety_notes=limit_notes,
            )

        if sanitized_input.is_pure_adversarial:
            reply_text, safety_notes = build_fallback_chat_reply(
                sanitized_input=sanitized_input,
                context_data=context_data,
                preferences=minimized_prefs,
            )
            return self._build_chat_response(
                reply=reply_text,
                context_data=context_data,
                provider=self.FALLBACK_PROVIDER_NAME,
                model=None,
                is_generative=False,
                is_fallback=True,
                fallback_reason="Request declined by assistant safety policy.",
                preferences_shared=False,
                safety_notes=safety_notes,
            )

        dedup_seed = "|".join(
            [
                context_data.city_id,
                sanitized_input.message,
                sanitized_input.planned_activity or "",
                sanitized_input.planned_time or "",
                payload.language,
                str(minimized_prefs.shared),
                minimized_prefs.sensitivity,
                minimized_prefs.outdoor_activity,
                str(minimized_prefs.sensitive_group),
                str(len(bounded_history.turns)),
                bounded_history.turns[-1].content[:120] if bounded_history.turns else "",
            ]
        )
        dedup_key = "chat:" + hashlib.sha256(dedup_seed.encode("utf-8")).hexdigest()[:24]

        return await self._deduplicator.run(
            dedup_key,
            lambda: self._execute_chat(
                payload=payload,
                sanitized_input=sanitized_input,
                minimized_prefs=minimized_prefs,
                bounded_history=bounded_history,
                context_data=context_data,
            ),
        )

    async def _execute_chat(
        self,
        *,
        payload: AssistantChatRequest,
        sanitized_input,
        minimized_prefs,
        bounded_history,
        context_data: EnvironmentalContextData,
    ) -> AssistantChatResponse:
        fallback_reason: str | None = None

        if self.gemini_provider.is_configured:
            contents = build_gemini_chat_contents(
                history=bounded_history,
                context_text=context_data.prompt_context_text,
                sanitized_input=sanitized_input,
                preferences=minimized_prefs,
                temperature_unit=payload.temperature_unit,
                max_input_chars=self.settings.ai_max_input_chars,
            )
            system_instruction = build_chat_system_instruction(payload.language)

            acquired = False
            try:
                await asyncio.wait_for(self._semaphore.acquire(), timeout=5.0)
                acquired = True
            except TimeoutError:
                fallback_reason = (
                    "AI service is currently busy with concurrent requests; using rule-based fallback."
                )

            if acquired:
                try:
                    result = await self.gemini_provider.generate_content(
                        contents=contents,
                        system_instruction=system_instruction,
                        max_output_tokens=self.settings.gemini_max_output_tokens_chat,
                    )
                    validated = validate_chat_response(
                        result.text,
                        context_data.summary,
                        user_message=sanitized_input.message,
                        context_data=context_data,
                    )
                    if validated.is_valid:
                        final_reply = validated.text
                        if should_render_verified_snapshot(
                            sanitized_input.message,
                            history=bounded_history.turns,
                            city=context_data.summary.city,
                        ):
                            snapshot_md = build_verified_snapshot_markdown(
                                context_data,
                                temperature_unit=payload.temperature_unit,
                                language=sanitized_input.detected_language,
                            )
                            cleaned_reply = strip_duplicate_snapshot_prefix(validated.text)
                            final_reply = f"{snapshot_md}\n\n{cleaned_reply}"
                        return self._build_chat_response(
                            reply=final_reply,
                            context_data=context_data,
                            provider=self.gemini_provider.PROVIDER_NAME,
                            model=result.model,
                            is_generative=True,
                            is_fallback=False,
                            fallback_reason=None,
                            preferences_shared=minimized_prefs.shared,
                            safety_notes=validated.safety_notes,
                        )
                    fallback_reason = (
                        validated.rejection_reason
                        or "AI response failed validation; using rule-based fallback."
                    )
                except GeminiProviderError as exc:
                    fallback_reason = exc.user_message
                    logger.info("Chat falling back to rule engine category=%s", exc.category)
                finally:
                    self._semaphore.release()
        else:
            fallback_reason = self.gemini_provider.get_status().reason

        reply_text, safety_notes = build_fallback_chat_reply(
            sanitized_input=sanitized_input,
            context_data=context_data,
            preferences=minimized_prefs,
            temperature_unit=payload.temperature_unit,
        )
        return self._build_chat_response(
            reply=reply_text,
            context_data=context_data,
            provider=self.FALLBACK_PROVIDER_NAME,
            model=None,
            is_generative=False,
            is_fallback=True,
            fallback_reason=fallback_reason,
            preferences_shared=False,
            safety_notes=safety_notes,
        )

    def _build_chat_response(
        self,
        *,
        reply: str,
        context_data: EnvironmentalContextData,
        provider: str,
        model: str | None,
        is_generative: bool,
        is_fallback: bool,
        fallback_reason: str | None,
        preferences_shared: bool,
        safety_notes: list[str],
    ) -> AssistantChatResponse:
        s = context_data.summary
        if is_generative:
            disclaimer = (
                "AI-generated response grounded in backend environmental data. "
                "Estimates and forecasts are informational and not medical advice."
            )
        else:
            disclaimer = (
                "Rule-based fallback response grounded in backend environmental data. "
                "Not a substitute for medical advice."
            )

        return AssistantChatResponse(
            reply=reply,
            city=s.city,
            provider=provider,
            model=model,
            is_demo=s.is_demo,
            is_generative=is_generative,
            is_fallback=is_fallback,
            mode="gemini-generative" if is_generative else "rule-based-fallback",
            fallback_reason=fallback_reason,
            context_summary=s,
            data_source=s.source,
            data_timestamp=s.observed_at or s.retrieved_at,
            data_freshness=s.freshness,
            preferences_shared=preferences_shared,
            safety_notes=safety_notes,
            disclaimer=disclaimer,
            timestamp=datetime.now(UTC),
        )

    async def get_insight(
        self,
        city: str = "Kolkata",
        *,
        refresh: bool = False,
        client_key: str = "local",
    ) -> AssistantInsightResponse:
        try:
            city_record = self.environment_service._resolve_supported_city(city)
        except HTTPException:
            allowed_invalid, retry_after = await self.rate_limiter.check_and_consume(
                f"invalid:{client_key}"
            )
            if not allowed_invalid:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many invalid requests. Please wait briefly before retrying.",
                    headers={"Retry-After": str(retry_after)},
                )
            raise
        city_id = city_record["id"]

        if not refresh:
            cached_entry = await self.insight_cache.get_fresh(city_id)
            if cached_entry is not None:
                return cached_entry.value.model_copy(
                    update={
                        "cached": True,
                        "cache_expires_at": cached_entry.expires_at,
                    }
                )

        allowed, retry_after = await self.rate_limiter.check_and_consume(
            f"insight:{client_key}"
        )
        if not allowed:
            stale_entry = await self.insight_cache.get_stale(city_id)
            if stale_entry is not None and not refresh:
                return stale_entry.value.model_copy(
                    update={
                        "cached": True,
                        "cache_expires_at": stale_entry.expires_at,
                    }
                )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Insight refresh rate limit exceeded. Please wait briefly before retrying.",
                headers={"Retry-After": str(retry_after)},
            )

        return await self._deduplicator.run(
            f"insight:{city_id}:{int(refresh)}",
            lambda: self._generate_and_cache_insight(city_record["name"], city_id),
        )

    async def _generate_and_cache_insight(
        self,
        city_name: str,
        city_id: str,
    ) -> AssistantInsightResponse:
        context_data = await self.context_engine.build_context(
            city_name,
            include_eco_reference=False,
        )
        s = context_data.summary
        fallback_reason: str | None = None

        if self.gemini_provider.is_configured:
            acquired = False
            try:
                await asyncio.wait_for(self._semaphore.acquire(), timeout=5.0)
                acquired = True
            except TimeoutError:
                fallback_reason = (
                    "AI service is currently busy with concurrent requests; using rule-based fallback."
                )

            if acquired:
                try:
                    result = await self.gemini_provider.generate_content(
                        contents=build_gemini_insight_contents(
                            context_data.prompt_context_text
                        ),
                        system_instruction=build_insight_system_instruction(),
                        max_output_tokens=self.settings.gemini_max_output_tokens_insight,
                        temperature=0.25,
                        response_mime_type="application/json",
                        response_schema=INSIGHT_RESPONSE_SCHEMA,
                    )
                    validated = validate_insight_response(
                        result.text,
                        context_summary=s,
                        context_data=context_data,
                    )
                    if validated.is_valid:
                        response = AssistantInsightResponse(
                            city=s.city,
                            country=s.country,
                            timezone=s.timezone,
                            title=validated.title,
                            insight=validated.insight,
                            recommendations=validated.recommendations,
                            provider=self.gemini_provider.PROVIDER_NAME,
                            model=result.model,
                            is_generative=True,
                            is_fallback=False,
                            mode="gemini-generative",
                            fallback_reason=None,
                            cached=False,
                            data_source=s.source,
                            data_timestamp=s.observed_at or s.retrieved_at,
                            data_freshness=s.freshness,
                            data_mode=s.data_mode,
                            context_summary=s,
                            disclaimer=(
                                "AI-generated insight grounded in backend environmental data. "
                                "Estimates and forecasts do not guarantee outdoor safety."
                            ),
                            generated_at=datetime.now(UTC),
                        )
                        entry = await self.insight_cache.set(city_id, response)
                        return response.model_copy(update={"cache_expires_at": entry.expires_at})
                    fallback_reason = (
                        validated.rejection_reason
                        or "Insight output failed validation; using rule-based fallback."
                    )
                except GeminiProviderError as exc:
                    fallback_reason = exc.user_message
                    logger.info("Insight falling back to rule engine category=%s", exc.category)
                finally:
                    self._semaphore.release()
        else:
            fallback_reason = self.gemini_provider.get_status().reason

        title, insight_text, recs = build_fallback_insight(context_data)
        safety_notes = build_safety_notes(s)
        disclaimer = (
            f"Rule-based insight fallback ({s.source}). "
            + (safety_notes[0] if safety_notes else "Not medical advice.")
        )
        fallback_response = AssistantInsightResponse(
            city=s.city,
            country=s.country,
            timezone=s.timezone,
            title=title,
            insight=insight_text,
            recommendations=recs,
            provider=self.FALLBACK_PROVIDER_NAME,
            model=None,
            is_generative=False,
            is_fallback=True,
            mode="rule-based-fallback",
            fallback_reason=fallback_reason,
            cached=False,
            data_source=s.source,
            data_timestamp=s.observed_at or s.retrieved_at,
            data_freshness=s.freshness,
            data_mode=s.data_mode,
            context_summary=s,
            disclaimer=disclaimer,
            generated_at=datetime.now(UTC),
        )
        short_ttl = min(60, self.settings.ai_insight_cache_ttl_seconds)
        entry = await self.insight_cache.set(
            city_id,
            fallback_response,
            ttl_seconds=short_ttl,
            stale_ttl_seconds=short_ttl * 2,
        )
        return fallback_response.model_copy(update={"cache_expires_at": entry.expires_at})


def get_assistant_service(
    request: Request,
    settings: Settings = Depends(get_settings),
    env_service: EnvironmentService = Depends(get_environment_service),
) -> AssistantService:
    """Return app-scoped AssistantService bound to current Settings and EnvironmentService."""
    registry: dict[tuple[int, int], AssistantService] | None = getattr(
        request.app.state, "_assistant_services", None
    )
    if registry is None:
        registry = {}
        request.app.state._assistant_services = registry

    cache_key = (id(settings), id(env_service))
    svc = registry.get(cache_key)
    if svc is None:
        svc = AssistantService(settings=settings, environment_service=env_service)
        registry[cache_key] = svc
    return svc
