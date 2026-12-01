from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
import logging
from typing import Any, Callable, Literal

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.core.config import Settings

logger = logging.getLogger("airwise.providers.gemini")

GeminiErrorCategory = Literal[
    "unconfigured",
    "disabled",
    "auth_error",
    "quota_exhausted",
    "rate_limited",
    "model_unavailable",
    "timeout",
    "invalid_response",
    "provider_error",
]


class GeminiProviderError(Exception):
    """Safe, sanitized error raised when Gemini generation cannot complete."""

    def __init__(
        self,
        category: GeminiErrorCategory,
        user_message: str,
        *,
        status_code: int | None = None,
        retry_after_seconds: float | None = None,
    ) -> None:
        super().__init__(user_message)
        self.category = category
        self.user_message = user_message
        self.status_code = status_code
        self.retry_after_seconds = retry_after_seconds


@dataclass(frozen=True)
class GeminiGenerationResult:
    text: str
    model: str
    finish_reason: str | None = None
    prompt_tokens: int | None = None
    output_tokens: int | None = None


@dataclass(frozen=True)
class GeminiProviderStatus:
    configured: bool
    available: bool
    mode: Literal["generative", "fallback"]
    model: str | None
    reason: str | None = None
    cooldown_until: datetime | None = None


class GeminiProvider:
    """Async Google Gen AI SDK wrapper with bounded timeouts, retries, and safe failure tracking."""

    PROVIDER_NAME = "google-gemini"

    def __init__(
        self,
        settings: Settings,
        *,
        client_factory: Callable[[str, types.HttpOptions], Any] | None = None,
    ) -> None:
        self.settings = settings
        self._client_factory = client_factory
        self._client: Any | None = None
        self._client_api_key: str | None = None
        self._last_error_category: GeminiErrorCategory | None = None
        self._last_error_reason: str | None = None
        self._cooldown_until: datetime | None = None

    @property
    def is_enabled(self) -> bool:
        return self.settings.enable_ai_assistant

    @property
    def is_configured(self) -> bool:
        return self.is_enabled and self.settings.active_gemini_api_key is not None

    def get_status(self, now: datetime | None = None) -> GeminiProviderStatus:
        current = now or datetime.now(UTC)
        if not self.is_enabled:
            return GeminiProviderStatus(
                configured=False,
                available=False,
                mode="fallback",
                model=None,
                reason="AI assistant integration is disabled in server configuration.",
            )

        api_key = self.settings.active_gemini_api_key
        if not api_key:
            return GeminiProviderStatus(
                configured=False,
                available=False,
                mode="fallback",
                model=self.settings.gemini_model,
                reason="GEMINI_API_KEY is not configured; using rule-based fallback.",
            )

        if self._cooldown_until is not None and current < self._cooldown_until:
            return GeminiProviderStatus(
                configured=True,
                available=False,
                mode="fallback",
                model=self.settings.gemini_model,
                reason=self._last_error_reason
                or "Gemini provider temporarily unavailable; using rule-based fallback.",
                cooldown_until=self._cooldown_until,
            )

        return GeminiProviderStatus(
            configured=True,
            available=True,
            mode="generative",
            model=self.settings.gemini_model,
            reason=None,
        )

    def _get_client(self) -> Any:
        api_key = self.settings.active_gemini_api_key
        if not api_key:
            raise GeminiProviderError(
                "unconfigured",
                "GEMINI_API_KEY is not configured.",
            )

        if self._client is not None and self._client_api_key == api_key:
            return self._client

        timeout_ms = max(1000, int(self.settings.gemini_timeout_seconds * 1000))
        http_options = types.HttpOptions(
            timeout=timeout_ms,
            retry_options=types.HttpRetryOptions(attempts=1),
        )

        if self._client_factory is not None:
            self._client = self._client_factory(api_key, http_options)
        else:
            self._client = genai.Client(api_key=api_key, http_options=http_options)
        self._client_api_key = api_key
        return self._client

    def _record_success(self) -> None:
        self._last_error_category = None
        self._last_error_reason = None
        self._cooldown_until = None

    def _record_failure(
        self,
        category: GeminiErrorCategory,
        reason: str,
        cooldown_seconds: float | None = None,
    ) -> None:
        self._last_error_category = category
        self._last_error_reason = reason
        if cooldown_seconds and cooldown_seconds > 0:
            self._cooldown_until = datetime.now(UTC) + timedelta(seconds=cooldown_seconds)

    @staticmethod
    def _parse_retry_after(exc: genai_errors.APIError) -> float | None:
        response = getattr(exc, "response", None)
        headers = getattr(response, "headers", None)
        if not headers:
            return None
        raw = headers.get("Retry-After") or headers.get("retry-after")
        if not raw:
            return None
        try:
            parsed = float(str(raw).strip())
            return parsed if parsed >= 0 else None
        except ValueError:
            return None

    @staticmethod
    def _classify_api_error(exc: genai_errors.APIError) -> tuple[GeminiErrorCategory, str, bool]:
        code = getattr(exc, "code", None)
        status_text = str(getattr(exc, "status", "") or "").upper()
        message_text = str(getattr(exc, "message", "") or "").lower()

        if code in (401, 403) or status_text in {"UNAUTHENTICATED", "PERMISSION_DENIED"}:
            return (
                "auth_error",
                "Gemini API authentication failed; using rule-based fallback.",
                False,
            )

        if code == 404 or status_text == "NOT_FOUND":
            return (
                "model_unavailable",
                "Configured Gemini model is unavailable; using rule-based fallback.",
                False,
            )

        if code == 429 or status_text == "RESOURCE_EXHAUSTED":
            if "quota" in message_text or "exceeded" in message_text or "billing" in message_text:
                return (
                    "quota_exhausted",
                    "Gemini API quota exhausted; using rule-based fallback.",
                    False,
                )
            return (
                "rate_limited",
                "Gemini API rate limit reached; using rule-based fallback.",
                False,
            )

        if code in (408, 504) or status_text == "DEADLINE_EXCEEDED":
            return (
                "timeout",
                "Gemini request timed out; using rule-based fallback.",
                True,
            )

        if (isinstance(code, int) and code >= 500) or status_text in {"UNAVAILABLE", "INTERNAL"}:
            return (
                "provider_error",
                "Gemini service is temporarily unavailable; using rule-based fallback.",
                True,
            )

        return (
            "provider_error",
            "Gemini request could not be completed; using rule-based fallback.",
            False,
        )

    @staticmethod
    def _build_safety_settings() -> list[types.SafetySetting]:
        # Standard Gemini safety thresholds (never weaken below BLOCK_MEDIUM_AND_ABOVE,
        # and avoid overly strict BLOCK_LOW_AND_ABOVE that blocks benign health advice).
        return [
            types.SafetySetting(
                category="HARM_CATEGORY_HARASSMENT",
                threshold="BLOCK_MEDIUM_AND_ABOVE",
            ),
            types.SafetySetting(
                category="HARM_CATEGORY_HATE_SPEECH",
                threshold="BLOCK_MEDIUM_AND_ABOVE",
            ),
            types.SafetySetting(
                category="HARM_CATEGORY_SEXUALLY_EXPLICIT",
                threshold="BLOCK_MEDIUM_AND_ABOVE",
            ),
            types.SafetySetting(
                category="HARM_CATEGORY_DANGEROUS_CONTENT",
                threshold="BLOCK_MEDIUM_AND_ABOVE",
            ),
        ]

    @staticmethod
    def _summarize_safety_diagnostics(response: Any) -> tuple[str | None, str | None, list[str]]:
        prompt_fb = getattr(response, "prompt_feedback", None)
        block_reason = getattr(prompt_fb, "block_reason", None)
        block_str = str(block_reason) if block_reason else None

        candidates = getattr(response, "candidates", None)
        finish_reason: str | None = None
        flagged: list[str] = []

        if isinstance(candidates, list) and candidates:
            cand = candidates[0]
            raw_finish = getattr(cand, "finish_reason", None)
            if raw_finish is not None:
                finish_reason = str(raw_finish)
            ratings = getattr(cand, "safety_ratings", None) or []
            for rating in ratings:
                prob = str(getattr(rating, "probability", "") or "")
                cat = str(getattr(rating, "category", "") or "")
                if prob and "NEGLIGIBLE" not in prob.upper():
                    flagged.append(f"{cat}:{prob}")

        return finish_reason, block_str, flagged

    @classmethod
    def _extract_text(cls, response: Any) -> tuple[str, str | None]:
        finish_reason, block_reason, flagged = cls._summarize_safety_diagnostics(response)

        extracted_parts: list[str] = []
        candidates = getattr(response, "candidates", None)
        if isinstance(candidates, list) and candidates:
            content = getattr(candidates[0], "content", None)
            parts = getattr(content, "parts", None) if content else None
            if isinstance(parts, list):
                for part in parts:
                    if getattr(part, "thought", False):
                        continue
                    part_text = getattr(part, "text", None)
                    if isinstance(part_text, str) and part_text.strip():
                        extracted_parts.append(part_text.strip())

        text = "\n\n".join(extracted_parts).strip() if extracted_parts else ""
        if not text:
            try:
                fallback_text = getattr(response, "text", None)
                if isinstance(fallback_text, str):
                    text = fallback_text.strip()
            except Exception:
                text = ""

        if not text:
            usage = getattr(response, "usage_metadata", None)
            thoughts_tokens = getattr(usage, "thoughts_token_count", None) if usage else None
            output_tokens = getattr(usage, "candidates_token_count", None) if usage else None
            logger.warning(
                "Gemini empty/blocked response finish_reason=%s block_reason=%s flagged=%s thoughts_tokens=%s output_tokens=%s",
                finish_reason,
                block_reason,
                flagged or "none",
                thoughts_tokens,
                output_tokens,
            )
            if block_reason or (finish_reason and "SAFETY" in finish_reason.upper()):
                raise GeminiProviderError(
                    "invalid_response",
                    "Gemini response was filtered by safety policy; using rule-based fallback.",
                )
            if finish_reason and "MAX_TOKENS" in finish_reason.upper():
                raise GeminiProviderError(
                    "invalid_response",
                    "Gemini reached output token limit before completing response; using rule-based fallback.",
                )
            raise GeminiProviderError(
                "invalid_response",
                "Gemini returned an empty response; using rule-based fallback.",
            )

        return text, finish_reason

    async def generate_content(
        self,
        *,
        contents: Any,
        system_instruction: str,
        max_output_tokens: int,
        temperature: float | None = None,
        response_mime_type: str | None = None,
        response_schema: Any | None = None,
    ) -> GeminiGenerationResult:
        if not self.is_enabled:
            raise GeminiProviderError(
                "disabled",
                "AI assistant integration is disabled; using rule-based fallback.",
            )

        if not self.is_configured:
            raise GeminiProviderError(
                "unconfigured",
                "GEMINI_API_KEY is not configured; using rule-based fallback.",
            )

        now = datetime.now(UTC)
        if self._cooldown_until is not None and now < self._cooldown_until:
            remaining = max(1.0, (self._cooldown_until - now).total_seconds())
            raise GeminiProviderError(
                self._last_error_category or "rate_limited",
                self._last_error_reason
                or "Gemini provider is cooling down; using rule-based fallback.",
                retry_after_seconds=round(remaining, 1),
            )

        client = self._get_client()
        model_name = self.settings.gemini_model
        effective_temp = (
            temperature if temperature is not None else self.settings.gemini_temperature
        )

        config_kwargs: dict[str, Any] = {
            "system_instruction": system_instruction,
            "temperature": effective_temp,
            "max_output_tokens": max_output_tokens,
            "safety_settings": self._build_safety_settings(),
        }
        if response_mime_type is not None:
            config_kwargs["response_mime_type"] = response_mime_type
        if response_schema is not None:
            config_kwargs["response_schema"] = response_schema

        config = types.GenerateContentConfig(**config_kwargs)

        attempts = self.settings.gemini_max_retries + 1
        hard_timeout = self.settings.gemini_timeout_seconds + 1.0

        for attempt in range(attempts):
            try:
                response = await asyncio.wait_for(
                    client.aio.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=config,
                    ),
                    timeout=hard_timeout,
                )
                text, finish_reason = self._extract_text(response)
                usage = getattr(response, "usage_metadata", None)
                prompt_tokens = getattr(usage, "prompt_token_count", None) if usage else None
                output_tokens = (
                    getattr(usage, "candidates_token_count", None) if usage else None
                )
                self._record_success()
                return GeminiGenerationResult(
                    text=text,
                    model=model_name,
                    finish_reason=finish_reason,
                    prompt_tokens=prompt_tokens,
                    output_tokens=output_tokens,
                )

            except GeminiProviderError:
                raise

            except genai_errors.APIError as exc:
                category, reason, retryable = self._classify_api_error(exc)
                retry_after = self._parse_retry_after(exc)
                code = getattr(exc, "code", None)
                logger.warning(
                    "Gemini APIError category=%s code=%s model=%s attempt=%d/%d",
                    category,
                    code,
                    model_name,
                    attempt + 1,
                    attempts,
                )
                if retryable and attempt < attempts - 1:
                    await asyncio.sleep(
                        self.settings.gemini_retry_backoff_seconds * (2**attempt)
                    )
                    continue

                if category in {"auth_error", "model_unavailable"}:
                    self._record_failure(category, reason, cooldown_seconds=120.0)
                elif category in {"quota_exhausted", "rate_limited"}:
                    cooldown = min(max(retry_after or 30.0, 5.0), 300.0)
                    self._record_failure(category, reason, cooldown_seconds=cooldown)
                raise GeminiProviderError(
                    category,
                    reason,
                    status_code=code if isinstance(code, int) else None,
                    retry_after_seconds=retry_after,
                ) from exc

            except (TimeoutError, asyncio.TimeoutError, httpx.TimeoutException) as exc:
                logger.warning(
                    "Gemini request timeout model=%s attempt=%d/%d",
                    model_name,
                    attempt + 1,
                    attempts,
                )
                if attempt < attempts - 1:
                    await asyncio.sleep(
                        self.settings.gemini_retry_backoff_seconds * (2**attempt)
                    )
                    continue
                raise GeminiProviderError(
                    "timeout",
                    "Gemini response timed out; using rule-based fallback.",
                ) from exc

            except Exception as exc:
                logger.warning(
                    "Unexpected Gemini provider failure type=%s model=%s",
                    type(exc).__name__,
                    model_name,
                )
                raise GeminiProviderError(
                    "provider_error",
                    "Gemini service encountered an unexpected error; using rule-based fallback.",
                ) from exc

        raise GeminiProviderError(
            "provider_error",
            "Gemini request exhausted retries; using rule-based fallback.",
        )
