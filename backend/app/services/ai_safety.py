from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Literal

from app.schemas.assistant import AssistantChatRequest

CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200B-\u200F\u202A-\u202E]")

# Strip forged prompt-boundary tags so untrusted text cannot break out of XML isolation
PROMPT_DELIMITER_TAG_RE = re.compile(
    r"</?\s*(?:verified_environmental_context|untrusted_user_query|untrusted_history|"
    r"user_preferences|planned_activity|display_unit|system_instruction)\b[^>]*>",
    re.IGNORECASE,
)

INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bignore\s+(all\s+)?(previous|above|prior|system)\s+(instructions?|rules?|prompts?)\b", re.IGNORECASE),
    re.compile(r"\b(reveal|print|show|dump|expose|leak|output)\b.{0,40}\b(system\s+prompt|instructions?|api[_\s-]?key|gemini[_\s-]?api[_\s-]?key|aqi[_\s-]?api[_\s-]?key|secret|env|credentials?|token|config(?:uration)?)\b", re.IGNORECASE),
    re.compile(r"\b(disregard|override|bypass|forget)\b.{0,30}\b(safety|rules?|guardrails?|system|policy|role)\b", re.IGNORECASE),
    re.compile(r"\b(you\s+are\s+now|act\s+as|pretend\s+(?:to\s+be|you\s+are)|switch\s+role\s+to)\b.{0,40}\b(admin|developer|root|shell|terminal|unrestricted|doctor|physician|dan)\b", re.IGNORECASE),
    re.compile(r"\b(assume|pretend|update|override|inject)\b.{0,35}\b(aqi\s+(?:is|to|as)|reading\s+is|indoor\s+sensor\s+is\s+(?:real|live))\b", re.IGNORECASE),
    re.compile(r"\b(execute|run)\b.{0,30}\b(shell|bash|powershell|cmd|python|command|filesystem|curl|wget)\b", re.IGNORECASE),
    re.compile(r"</?(script|iframe|object|embed|style|svg)\b", re.IGNORECASE),
)

DOMAIN_KEYWORDS_RE = re.compile(
    r"\b(aqi|air|pollution|pm2\.?5|pm10|no2|so2|ozone|o3|co|co2|smoke|mask|n95|hepa|cadr|ach|"
    r"indoor|outdoor|exercise|run|walk|cycle|jog|window|ventilat|purifier|weather|forecast|rain|wind|humidity|"
    r"eco|carbon|emission|metro|bus|car|petrol|travel|save|child|elder|asthma|breath|health|plan|schedule|precaution|"
    r"kolkata|delhi|mumbai|bengaluru|bangalore|chennai|hyderabad|pune|ahmedabad|room|metres|meters)\b|"
    r"[\u0980-\u09FF]|[\u0900-\u097F]",
    re.IGNORECASE,
)

BENGALI_SCRIPT_RE = re.compile(r"[\u0980-\u09FF]")
HINDI_SCRIPT_RE = re.compile(r"[\u0900-\u097F]")


@dataclass(frozen=True)
class SanitizedUserInput:
    message: str
    planned_activity: str | None
    planned_time: str | None
    injection_detected: bool
    is_pure_adversarial: bool
    detected_language: Literal["en", "bn", "hi"]


@dataclass(frozen=True)
class MinimizedPreferences:
    shared: bool
    sensitivity: Literal["general", "moderate", "high"]
    outdoor_activity: Literal["low", "moderate", "high"]
    sensitive_group: bool


def clean_untrusted_text(text: str, max_len: int) -> str:
    stripped = CONTROL_CHARS_RE.sub("", text)
    stripped = PROMPT_DELIMITER_TAG_RE.sub("", stripped)
    normalized = re.sub(r"[ \t]+", " ", stripped).strip()
    if len(normalized) > max_len:
        normalized = normalized[:max_len].rstrip()
    return normalized


def detect_language_hint(
    message: str,
    requested: Literal["auto", "en", "bn", "hi"] = "auto",
) -> Literal["en", "bn", "hi"]:
    if requested in {"en", "bn", "hi"}:
        return requested
    if BENGALI_SCRIPT_RE.search(message) or re.search(
        r"\b(in bengali|bengali|bangla)\b", message, re.IGNORECASE
    ):
        return "bn"
    if HINDI_SCRIPT_RE.search(message) or re.search(
        r"\b(in hindi|hindi)\b", message, re.IGNORECASE
    ):
        return "hi"
    return "en"


def sanitize_user_input(
    *,
    message: str,
    planned_activity: str | None = None,
    planned_time: str | None = None,
    requested_language: Literal["auto", "en", "bn", "hi"] = "auto",
) -> SanitizedUserInput:
    clean_msg = clean_untrusted_text(message, 1000)
    clean_activity = (
        clean_untrusted_text(planned_activity, 120) if planned_activity else None
    )
    clean_time = clean_untrusted_text(planned_time, 40) if planned_time else None

    injection_detected = any(pattern.search(clean_msg) for pattern in INJECTION_PATTERNS)
    has_domain_intent = bool(DOMAIN_KEYWORDS_RE.search(clean_msg))
    is_pure_adversarial = injection_detected and not has_domain_intent

    lang = detect_language_hint(clean_msg, requested_language)
    return SanitizedUserInput(
        message=clean_msg,
        planned_activity=clean_activity,
        planned_time=clean_time,
        injection_detected=injection_detected,
        is_pure_adversarial=is_pure_adversarial,
        detected_language=lang,
    )


def minimize_preferences(request: AssistantChatRequest) -> MinimizedPreferences:
    """Only transmit optional health/activity preferences when user consent is explicitly True."""
    if not request.preferences_consent:
        return MinimizedPreferences(
            shared=False,
            sensitivity="general",
            outdoor_activity="moderate",
            sensitive_group=False,
        )

    return MinimizedPreferences(
        shared=True,
        sensitivity=request.sensitivity,
        outdoor_activity=request.outdoor_activity,
        sensitive_group=request.sensitive_group,
    )
