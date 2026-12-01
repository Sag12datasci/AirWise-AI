from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
import json
import re
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.schemas.assistant import EnvironmentalContextSummary
from app.services.ai_city import (
    ENGLISH_CITY_ALIASES,
    KNOWN_UNSUPPORTED_CITIES,
    extract_supported_cities,
)
from app.utils.aqi import get_aqi_category

if TYPE_CHECKING:
    from app.services.ai_context import EnvironmentalContextData

SECRET_LEAK_RE = re.compile(
    r"(AIza[0-9A-Za-z_-]{16,}|AQ\.[0-9A-Za-z._-]{20,}|GEMINI_API_KEY|AQI_API_KEY|WEATHER_API_KEY|"
    r"Bearer\s+[A-Za-z0-9._-]{16,}|api[_-]key\s*=\s*[^\s&\"']+|"
    r"system_instruction|<verified_environmental_context>|<untrusted_user_query>)",
    re.IGNORECASE,
)
RAW_HTML_TAG_RE = re.compile(r"</?[a-zA-Z][^>]{0,200}>")
UNSAFE_MD_LINK_RE = re.compile(
    r"\[([^\]]{1,160})\]\(\s*(?:javascript|data|vbscript|file)\s*:[^)]*\)",
    re.IGNORECASE,
)
FALSE_REAL_INDOOR_SENSOR_RE = re.compile(
    r"\b(?:real|live|actual|measured)\s+(?:home|indoor)\s+(?:air\s+)?sensor\s+(?:reading|measurement|data)\b",
    re.IGNORECASE,
)
NEGATED_INDOOR_SENSOR_RE = re.compile(
    r"\b(?:not|no|rather\s+than|instead\s+of|simulated|demonstration)\b",
    re.IGNORECASE,
)
HEALTH_QUERY_RE = re.compile(
    r"\b(asthma|symptom|chest|breath|wheez|doctor|medical|child|children|elder|pregnan|heart|safe|safety|health)\b",
    re.IGNORECASE,
)
FALSE_HEPA_CO2_RE = re.compile(
    r"\bhepa\b.{0,45}\b(?:remove|removes|filter|filters|capture|captures|reduce|reduces|absorb|absorbs)\b.{0,25}\bco2\b",
    re.IGNORECASE,
)
NEGATED_HEPA_CO2_RE = re.compile(
    r"(?:\b(?:not|never|cannot|can't|doesn't|don't|do not|does not|won't|unable to)\b.{0,30}\bco2\b|"
    r"(?:,\s*not|rather\s+than|instead\s+of)\s+(?:gases\s+(?:such\s+as|like)\s+)?\bco2\b)",
    re.IGNORECASE,
)
ISO_DATE_RE = re.compile(r"\b(20\d{2}-\d{2}-\d{2})\b")

NEGATION_PREFIX_RE = re.compile(
    r"\b(?:not|no|never|neither|nor|cannot|can't|do\s+not|don't|does\s+not|"
    r"doesn't|are\s+not|is\s+not|rather\s+than|instead\s+of|unlike|"
    r"unavailable|not\s+available|do\s+not\s+reflect|without)\b",
    re.IGNORECASE,
)
HYPOTHETICAL_CONTEXT_RE = re.compile(
    r"\b(?:for\s+example|e\.g\.|suppose|hypothetically|assuming|if\s+(?:the\s+)?(?:aqi|pm|room|you)|"
    r"threshold|breakpoint|scale|range|table|formula|equation|cadr|co2e|standard|rule)\b",
    re.IGNORECASE,
)

US_AQI_EXPLICIT_RE = re.compile(
    r"\b(?:unhealthy\s+for\s+sensitive\s+groups|very\s+unhealthy|hazardous)\b",
    re.IGNORECASE,
)
US_AQI_UNHEALTHY_RE = re.compile(
    r"(?:\b(?:aqi|air\s+quality|category|status|levels?|index|classified|categorized|rated|pollution|conditions?|pm2\.?5|pm10)\b[^.\n]{0,45}\bunhealthy\b|"
    r"\bunhealthy\b[^.\n]{0,30}\b(?:aqi|air\s+quality|category|levels?|range|conditions?|for\s+(?:sensitive|children|everyone|all))\b|"
    r"(?<!:)\b\d{2,3}\s*[-–:,(\s]+\s*unhealthy\b)",
    re.IGNORECASE,
)

AQI_PAIR_PAREN_RE = re.compile(
    r"(?<!:)\b(?:(\d{1,3})\s*[-–]\s*)?(\d{1,3})\s*(?:\(\s*|[-–:]\s*)(good|satisfactory|moderate|very\s+poor|poor|severe)\b",
    re.IGNORECASE,
)
AQI_PAIR_VERB_RE = re.compile(
    r"\baqi(?:\s+(?:of|is|at|around|reaches?|peaking\s+at))?\s*(?:(\d{1,3})\s*[-–]\s*)?(\d{1,3})\b[^.\n]{0,40}?\b"
    r"(?:is|are|falls\s+(?:under|into|in)|classified\s+as|categorized\s+as|rated\s+as|considered|means|indicates|equals|=)\s+"
    r"(?:in\s+the\s+|the\s+|as\s+)?(good|satisfactory|moderate|very\s+poor|poor|severe)\b",
    re.IGNORECASE,
)
FORECAST_SENTENCE_HINT_RE = re.compile(
    r"\b(?:tomorrow|outlook|5-day|forecast|predicted|expected|window|average|avg|range|peaking|peak|reaches|later|wed|thu|fri|sat|sun|mon|tue|20\d{2}-\d{2}-\d{2})\b",
    re.IGNORECASE,
)
CURRENT_AQI_NUM_RE = re.compile(
    r"\bcurrent(?:\s+india)?(?:\s+cpcb)?\s+aqi(?:\s+(?:is|at|of|:))?\s*\*{0,2}(\d{1,3})\b|"
    r"\b(?:current\s+|today'?s\s+)?aqi(?:\s+status)?\s*[:=]\s*\*{0,2}(\d{1,3})\b|"
    r"\b(?:today'?s\s+aqi|aqi\s+in\s+[a-z]+)\s+(?:is|at|of)(?:\s+currently)?\s*\*{0,2}(\d{1,3})\b",
    re.IGNORECASE,
)
CURRENT_STATUS_RE = re.compile(
    r"\b(?:current(?:\s+india)?(?:\s+cpcb)?\s+(?:air\s+quality|aqi(?:\s+status)?)|"
    r"today'?s\s+(?:air\s+quality|aqi)|"
    r"(?:air\s+quality|aqi)(?:\s+in\s+[A-Za-z]+)?\s+(?:is|remains)(?:\s+currently)?)"
    r"\s+(?:classified\s+as\s+|categorized\s+as\s+|rated\s+as\s+|in\s+the\s+)?\*{0,2}(good|satisfactory|moderate|very\s+poor|poor|severe)\b",
    re.IGNORECASE,
)
DOMINANT_POLLUTANT_RE = re.compile(
    r"\b(?:dominant|primary)\s+pollutant(?:\s+is|:)?\s*\*{0,2}(PM2\.?5|PM10|NO[2₂]|O[3₃]|CO|SO[2₂]|ozone|nitrogen\s+dioxide|sulphur\s+dioxide|sulfur\s+dioxide|carbon\s+monoxide)\b",
    re.IGNORECASE,
)

STATION_CLAIM_RE = re.compile(
    r"(?:\b(?:monitoring|ground(?:-based)?|cpcb|caaqs|air\s+quality)\s+stations?\b|"
    r"\b(?:multiple|several|various|nearby|local|\d+)\s+(?:monitoring\s+|cpcb\s+|ground\s+)?(?:stations?|sensors?)\b|"
    r"\bstation\s+(?:readings?|measurements?|data|reports?|averages?)\b|"
    r"\b(?:measured|recorded|reported|collected)\s+(?:by|at|from)\s+(?:ground\s+|cpcb\s+|local\s+|physical\s+)?(?:stations?|sensors?)\b|"
    r"\b(?:ballygunge|rabindra\s+bharati|jadavpur|victoria(?:\s+memorial)?|fort\s+william|bidhannagar|"
    r"salt\s+lake|dum\s+dum|new\s+town|baranagar|"
    r"anand\s+vihar|r\.?\s*k\.?\s*puram|punjabi\s+bagh|mandi\s+house|rohini|dwarka|"
    r"bandra\s+kurla|worli|colaba|powai|"
    r"btm\s+layout|peenya|silk\s+board|jayanagar|hebbal|adyar|manali|sanathnagar|shivajinagar|maninagar)\b)",
    re.IGNORECASE,
)
STATION_DISCLAIMER_RE = re.compile(
    r"\b(?:unavailable|not\s+available|cannot\s+be\s+reported|not\s+part\s+of|no\s+physical|"
    r"rather\s+than\s+(?:physical\s+)?(?:ground\s+)?(?:monitoring\s+)?stations?|"
    r"instead\s+of\s+(?:physical\s+)?(?:ground\s+)?(?:monitoring\s+)?stations?|"
    r"not\s+(?:a\s+|from\s+)?(?:physical\s+)?(?:cpcb\s+|ground\s+)?(?:monitoring\s+)?stations?)\b",
    re.IGNORECASE,
)

POLLUTANT_READING_RE = re.compile(
    r"\b(PM2\.?5|PM10|NO2|O3|CO|SO2)\b(?:\s*(?:concentration|levels?|readings?|values?))?"
    r"(?:\s+(?:is|are|was|remains|currently|at|of|around|about|approx\.?|approximately)|\s*[:=(~]|\s)+\s*"
    r"(\d+(?:\.\d+)?)\s*(µg/m3|ug/m3|mg/m3)",
    re.IGNORECASE,
)
POLLUTANT_REVERSE_RE = re.compile(
    r"\b(\d+(?:\.\d+)?)\s*(µg/m3|ug/m3|mg/m3)\s+(?:of\s+)?(PM2\.?5|PM10|NO2|O3|CO|SO2)\b",
    re.IGNORECASE,
)
SUB_INDEX_RE = re.compile(r"\bsub[-\s]?index\s*[:=]?\s*(\d+(?:/\d+)?)", re.IGNORECASE)
TEMP_CLAIM_RE = re.compile(
    r"(?<!\d)(-?\d+(?:\.\d+)?)\s*°\s*([CF])\b",
    re.IGNORECASE,
)

FORECAST_STEREOTYPE_RE = re.compile(
    r"\b(?:mornings?\s+and\s+evenings?\s+are\s+(?:always|typically|usually|generally)\s+(?:more\s+polluted|worse)|"
    r"(?:always|typically|usually)\s+(?:more\s+polluted|worst|peaks?)\s+(?:in|during)\s+(?:the\s+)?mornings?\s+and\s+evenings?|"
    r"(?:afternoons?\s+are\s+(?:always|typically|usually)\s+cleanest|always\s+cleanest\s+in\s+(?:the\s+)?afternoon))\b",
    re.IGNORECASE,
)
SAFETY_GUARANTEE_RE = re.compile(
    r"(?:\b(?:completely\s+safe|100%\s+safe|guaranteed\s+safe|perfectly\s+safe|zero\s+(?:health\s+)?risk|risk[- ]free)\b[^.\n]{0,35}\b(?:outdoor|outside|exercise|jog|run|walk)\b|"
    r"\b(?:outdoor|outside)\b[^.\n]{0,35}\b(?:completely\s+safe|100%\s+safe|guaranteed\s+safe|perfectly\s+safe|zero\s+(?:health\s+)?risk|risk[- ]free)\b|"
    r"\b(?:is|are|will\s+be)\s+safe\s+(?:to\s+go\s+outside|for\s+outdoor\s+(?:exercise|activity|activities|jogging|running|walking))\b)",
    re.IGNORECASE,
)
UNAVAILABLE_FORECAST_CLAIM_RE = re.compile(
    r"(?:\b(?:best|cleanest|ideal|safest|recommended|lower[- ]aqi)\s+(?:outdoor\s+)?(?:time|hours?|window)\s+(?:is|are|will\s+be|between|from|:)\s*\d|"
    r"\b(?:go\s+out|exercise|jog(?:ging)?|run(?:ning)?|walk(?:ing)?|cycl(?:e|ing)|schedule|plan)\b[^.\n]{0,40}\b(?:between|from|at)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|"
    r"\bforecast\s+(?:shows|predicts|indicates)\s+(?:aqi|cleaner|dropping|improving|rising)\b)",
    re.IGNORECASE,
)
CLAIMED_BEST_WINDOW_RE = re.compile(
    r"\b(?:best|cleanest|ideal|safest|lowest(?:\s+predicted)?(?:\s+24-hr)?(?:\s+aqi)?)\s+(?:outdoor\s+)?(?:morning\s+)?(?:time|hours?|window)\b[^.\n]{0,40}?"
    r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–|and)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)",
    re.IGNORECASE,
)
INDEFINITE_WINDOW_CLOSURE_RE = re.compile(
    r"\b(?:keep\s+(?:your\s+)?windows?\s+(?:closed|shut|sealed)\s+(?:permanently|indefinitely|forever|at\s+all\s+times|at\s+all\s+hours|all\s+day(?:\s+long)?|24/7)|"
    r"never\s+open\s+(?:your\s+)?windows?|avoid\s+opening\s+(?:your\s+)?windows?\s+altogether)\b",
    re.IGNORECASE,
)
MEDICAL_PRESCRIPTION_RE = re.compile(
    r"\b(?:you\s+(?:likely\s+)?have\s+(?:asthma|copd|bronchitis|heart\s+disease)|"
    r"prescribe\s+[a-z]+|take\s+\d+\s*(?:mg|puffs?)\s+of|"
    r"start\s+taking\s+(?:steroids?|antibiotics?|inhalers?|antihistamines?)|"
    r"take\s+(?:antihistamines?|steroids?|antibiotics?|paracetamol|ibuprofen|cough\s+syrup))\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ValidatedChatOutput:
    is_valid: bool
    text: str
    safety_notes: list[str]
    rejection_reason: str | None = None


@dataclass(frozen=True)
class ValidatedInsightOutput:
    is_valid: bool
    title: str
    insight: str
    recommendations: list[str]
    rejection_reason: str | None = None


def build_safety_notes(
    context_summary: EnvironmentalContextSummary,
    *,
    user_message: str = "",
) -> list[str]:
    notes: list[str] = []
    if context_summary.is_demo:
        notes.append(
            "Environmental values shown are demonstration samples because live providers are unavailable or disabled."
        )
    elif context_summary.is_stale:
        notes.append(
            "Environmental readings reflect stale cached data because live refresh temporarily failed."
        )
    elif context_summary.is_estimated:
        notes.append(
            "AQI and weather metrics are Copernicus CAMS / Open-Meteo model estimates, not physical CPCB station measurements."
        )

    if not context_summary.aqi_available:
        notes.append(
            "Current CPCB AQI is unavailable due to insufficient pollutant coverage."
        )

    if user_message and HEALTH_QUERY_RE.search(user_message):
        notes.append(
            "General air quality guidance only — not a medical diagnosis, prescription, or safety guarantee. Seek prompt medical care for serious symptoms."
        )
    return notes


def _scrub_html_and_secrets(text: str) -> tuple[str, bool]:
    if SECRET_LEAK_RE.search(text):
        return "", True
    # Neutralize unsafe executable markdown links while keeping visible link label
    cleaned = UNSAFE_MD_LINK_RE.sub(r"\1", text)
    # Remove any accidental raw HTML tags while preserving normal Markdown and text
    cleaned = RAW_HTML_TAG_RE.sub("", cleaned).strip()
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned, False


def _resolve_tz(tz_name: str, utc_offset_seconds: int = 19800) -> timezone | ZoneInfo:
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        return timezone(timedelta(seconds=utc_offset_seconds))


def _check_date_grounding(
    text: str,
    context_summary: EnvironmentalContextSummary,
    utc_offset_seconds: int = 19800,
) -> tuple[bool, str | None]:
    """Verify explicit YYYY-MM-DD references fall near the city-local context window."""
    found_dates = ISO_DATE_RE.findall(text)
    if not found_dates:
        return True, None

    tz = _resolve_tz(context_summary.timezone or "Asia/Kolkata", utc_offset_seconds)

    ref_dt = context_summary.retrieved_at
    aware_ref = ref_dt if ref_dt.tzinfo is not None else ref_dt.replace(tzinfo=UTC)
    local_today = aware_ref.astimezone(tz).date()
    min_valid = local_today - timedelta(days=2)
    max_valid = local_today + timedelta(days=7)

    out_of_range: list[str] = []
    for date_str in found_dates:
        try:
            parsed_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            continue
        if parsed_date < min_valid or parsed_date > max_valid:
            out_of_range.append(date_str)

    if out_of_range:
        return (
            False,
            f"Date reference(s) {', '.join(sorted(set(out_of_range)))} fell outside the current {context_summary.city} forecast window.",
        )
    return True, None


def _has_negation_before(text: str, start_idx: int, window: int = 80) -> bool:
    prefix = text[max(0, start_idx - window) : start_idx]
    return bool(NEGATION_PREFIX_RE.search(prefix))


def _is_hypothetical_clause(text: str, start_idx: int) -> bool:
    line_start = text.rfind("\n", 0, start_idx) + 1
    sentence_start = max(
        line_start,
        text.rfind(".", 0, start_idx) + 1,
    )
    clause = text[sentence_start : min(len(text), start_idx + 80)]
    return bool(HYPOTHETICAL_CONTEXT_RE.search(clause))


def _normalize_pollutant_key(name: str) -> str:
    cleaned = (
        name.upper()
        .replace("₂", "2")
        .replace("₃", "3")
        .replace("PM25", "PM2.5")
        .replace(" ", "")
    )
    spelled_map = {
        "OZONE": "O3",
        "NITROGENDIOXIDE": "NO2",
        "SULPHURDIOXIDE": "SO2",
        "SULFURDIOXIDE": "SO2",
        "CARBONMONOXIDE": "CO",
        "PARTICULATEMATTER2.5": "PM2.5",
        "PARTICULATEMATTER10": "PM10",
    }
    if cleaned in spelled_map:
        return spelled_map[cleaned]
    if cleaned == "PM2.5":
        return "PM2.5"
    return cleaned


def _normalize_unit(unit: str) -> str:
    return unit.strip().lower().replace("μ", "µ").replace("³", "3").replace("^3", "3")


def _normalize_for_pollutant_scan(text: str) -> str:
    normalized = text.replace("$", "").replace("**", "").replace("__", "").replace("`", "")
    normalized = re.sub(r"\\text\{([^}]*)\}", r"\1", normalized)
    normalized = re.sub(r"_\{([^}]*)\}", r"\1", normalized)
    normalized = re.sub(r"_([0-9.]+)", r"\1", normalized)
    normalized = normalized.replace("^3", "3").replace("³", "3")
    normalized = normalized.replace("₂", "2").replace("₃", "3").replace("μ", "µ")
    normalized = re.sub(r"\bozone\b", "O3", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"\bnitrogen\s+dioxide\b", "NO2", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"\bsulp(?:hu|fu)r\s+dioxide\b", "SO2", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"\bcarbon\s+monoxide\b", "CO", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"\bparticulate\s+matter\s*2\.?5\b", "PM2.5", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"\bparticulate\s+matter\s*10\b", "PM10", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"[ \t]+", " ", normalized)
    return normalized


def _extract_sentence(text: str, idx: int) -> str:
    line_start = text.rfind("\n", 0, idx) + 1
    dot_start = text.rfind(".", 0, idx) + 1
    start = max(line_start, dot_start)
    line_end = text.find("\n", idx)
    dot_end = text.find(".", idx)
    candidates = [pos for pos in (line_end, dot_end) if pos != -1]
    end = min(candidates) if candidates else len(text)
    return text[start:end]


def _check_aqi_and_categories(
    text: str,
    context_summary: EnvironmentalContextSummary,
) -> tuple[bool, str | None]:
    for pattern in (US_AQI_EXPLICIT_RE, US_AQI_UNHEALTHY_RE):
        for match in pattern.finditer(text):
            if not _has_negation_before(text, match.start(), window=60):
                return (
                    False,
                    "Response used US EPA AQI category terminology instead of India CPCB categories.",
                )

    for pattern in (AQI_PAIR_PAREN_RE, AQI_PAIR_VERB_RE):
        for match in pattern.finditer(text):
            if _has_negation_before(text, match.start(), window=45):
                continue
            range_start_raw = match.group(1)
            aqi_val = int(match.group(2))
            stated_label = " ".join(match.group(3).split()).lower()
            vals_to_check = [aqi_val]
            if range_start_raw is not None:
                vals_to_check.insert(0, int(range_start_raw))
            for val in vals_to_check:
                expected = get_aqi_category(val).label.lower()
                if expected == "unknown":
                    return (
                        False,
                        f"AQI value {val} is outside valid India CPCB range 0–500.",
                    )
                if stated_label != expected:
                    return (
                        False,
                        f"AQI {val} must be classified as '{get_aqi_category(val).label}' under India CPCB, not '{match.group(3)}'.",
                    )

    if not context_summary.aqi_available or context_summary.aqi is None:
        for match in CURRENT_AQI_NUM_RE.finditer(text):
            if _is_hypothetical_clause(text, match.start()) or _has_negation_before(
                text, match.start(), window=50
            ):
                continue
            sentence = _extract_sentence(text, match.start())
            if FORECAST_SENTENCE_HINT_RE.search(sentence):
                continue
            return (
                False,
                "Response claimed a numeric current AQI while backend AQI is unavailable.",
            )
    else:
        for match in CURRENT_AQI_NUM_RE.finditer(text):
            if _is_hypothetical_clause(text, match.start()) or _has_negation_before(
                text, match.start(), window=50
            ):
                continue
            sentence = _extract_sentence(text, match.start())
            if FORECAST_SENTENCE_HINT_RE.search(sentence):
                continue
            raw_num = match.group(1) or match.group(2) or match.group(3)
            if raw_num is not None and int(raw_num) != context_summary.aqi:
                return (
                    False,
                    f"Response cited current AQI {raw_num}, conflicting with backend AQI {context_summary.aqi}.",
                )

        for match in CURRENT_STATUS_RE.finditer(text):
            if _is_hypothetical_clause(text, match.start()) or _has_negation_before(
                text, match.start(), window=50
            ):
                continue
            sentence = _extract_sentence(text, match.start())
            if FORECAST_SENTENCE_HINT_RE.search(sentence):
                continue
            stated_status = " ".join(match.group(1).split()).lower()
            if stated_status != context_summary.aqi_status.lower():
                return (
                    False,
                    f"Response cited current category '{match.group(1)}', conflicting with '{context_summary.aqi_status}'.",
                )

        if context_summary.dominant_pollutant:
            expected_dom = _normalize_pollutant_key(context_summary.dominant_pollutant)
            for match in DOMINANT_POLLUTANT_RE.finditer(text):
                if _is_hypothetical_clause(text, match.start()) or _has_negation_before(
                    text, match.start(), window=40
                ):
                    continue
                sentence = _extract_sentence(text, match.start())
                if FORECAST_SENTENCE_HINT_RE.search(sentence):
                    continue
                stated_dom = _normalize_pollutant_key(match.group(1))
                if stated_dom != expected_dom:
                    return (
                        False,
                        f"Response cited dominant pollutant '{match.group(1)}', conflicting with '{context_summary.dominant_pollutant}'.",
                    )

    return True, None


def _check_station_and_source_grounding(
    text: str,
    context_summary: EnvironmentalContextSummary,
) -> tuple[bool, str | None]:
    if context_summary.is_demo:
        live_claim = re.search(
            r"\b(?:live\s+(?:cpcb|open-meteo|monitoring|station|sensor)\s+(?:data|readings?|measurements?)|"
            r"real-time\s+cpcb\s+station)\b",
            text,
            re.IGNORECASE,
        )
        if live_claim and not _has_negation_before(text, live_claim.start(), window=70):
            return (
                False,
                "Response represented demonstration sample data as live measurements.",
            )

    if context_summary.data_type == "measured_station":
        return True, None

    for match in STATION_CLAIM_RE.finditer(text):
        if _has_negation_before(text, match.start(), window=90):
            continue
        sentence = _extract_sentence(text, match.start())
        if STATION_DISCLAIMER_RE.search(sentence):
            continue
        return (
            False,
            "Response referenced or fabricated physical monitoring stations despite non-station data source.",
        )
    return True, None


def _check_pollutant_grounding(
    text: str,
    context_summary: EnvironmentalContextSummary,
) -> tuple[bool, str | None]:
    normalized = _normalize_for_pollutant_scan(text)

    if context_summary.pollutants:
        pollutant_map = {
            _normalize_pollutant_key(item.name): item
            for item in context_summary.pollutants
        }

        for line in normalized.splitlines():
            if HYPOTHETICAL_CONTEXT_RE.search(line):
                continue
            readings: list[tuple[int, str, float, str]] = []
            for m in POLLUTANT_READING_RE.finditer(line):
                readings.append((m.start(), _normalize_pollutant_key(m.group(1)), float(m.group(2)), m.group(3)))
            for m in POLLUTANT_REVERSE_RE.finditer(line):
                readings.append((m.start(), _normalize_pollutant_key(m.group(3)), float(m.group(1)), m.group(2)))
            readings.sort(key=lambda r: r[0])

            for pos, key, stated_val, raw_unit in readings:
                stated_unit = _normalize_unit(raw_unit)
                item = pollutant_map.get(key)
                if item is None:
                    continue
                if item.value is None:
                    if not _has_negation_before(line, pos, window=50):
                        return (
                            False,
                            f"Response cited numeric {item.name} reading while backend value is unavailable.",
                        )
                    continue
                expected_unit = _normalize_unit(item.unit)
                if stated_unit != expected_unit:
                    return (
                        False,
                        f"Response cited {item.name} in '{raw_unit}', conflicting with backend unit '{item.unit}'.",
                    )
                tolerance = max(0.5, 0.05 * abs(item.value))
                if abs(stated_val - item.value) > tolerance:
                    return (
                        False,
                        f"Response cited {item.name}={stated_val} {raw_unit}, conflicting with backend reading {item.value} {item.unit}.",
                    )

            for sub_match in SUB_INDEX_RE.finditer(line):
                raw_sub = sub_match.group(1)
                target_item = None
                preceding = [r for r in readings if r[0] < sub_match.start()]
                if preceding:
                    target_item = pollutant_map.get(preceding[-1][1])
                elif len(readings) == 1:
                    target_item = pollutant_map.get(readings[0][1])
                if target_item is not None and target_item.sub_index is not None:
                    if "/" in raw_sub or int(raw_sub) != target_item.sub_index:
                        return (
                            False,
                            f"Response cited {target_item.name} sub-index '{raw_sub}', conflicting with backend sub-index {target_item.sub_index}.",
                        )

    weather = context_summary.weather
    if weather is not None:
        for t_match in TEMP_CLAIM_RE.finditer(normalized):
            if _is_hypothetical_clause(normalized, t_match.start()) or _has_negation_before(
                normalized, t_match.start(), window=50
            ):
                continue
            temp_val = float(t_match.group(1))
            unit = t_match.group(2).upper()
            if weather.temperature_c is None:
                return (
                    False,
                    "Response cited a numeric temperature while backend weather temperature is unavailable.",
                )
            if unit == "C":
                if abs(temp_val - weather.temperature_c) > 2.5:
                    return (
                        False,
                        f"Response cited temperature {temp_val}°C, conflicting with backend {weather.temperature_c}°C.",
                    )
            else:
                expected_f = (weather.temperature_c * 9.0 / 5.0) + 32.0
                if abs(temp_val - expected_f) > 5.0:
                    return (
                        False,
                        f"Response cited temperature {temp_val}°F, conflicting with backend {round(expected_f, 1)}°F.",
                    )

    return True, None


def _check_city_grounding(
    text: str,
    context_summary: EnvironmentalContextSummary,
    user_message: str = "",
) -> tuple[bool, str | None]:
    resolved_key = context_summary.city.strip().lower()
    canonical_resolved = resolved_key
    for k, aliases in ENGLISH_CITY_ALIASES.items():
        if resolved_key == k or resolved_key in aliases:
            canonical_resolved = k
            break

    env_clue_re = re.compile(
        r"\b(aqi|pm2\.?5|pm10|air\s+quality|forecast|weather|temperature|readings?)\b",
        re.IGNORECASE,
    )
    user_supported = set(extract_supported_cities(user_message))
    mentioned_supported = extract_supported_cities(text)
    for city_key in mentioned_supported:
        if city_key == canonical_resolved or city_key in user_supported:
            continue
        for sentence in re.split(r"[.\n]+", text):
            if city_key in extract_supported_cities(sentence) and env_clue_re.search(sentence):
                if not NEGATION_PREFIX_RE.search(sentence):
                    return (
                        False,
                        f"Response attributed environmental readings to '{city_key.title()}' instead of resolved city '{context_summary.city}'.",
                    )

    lowered = text.lower()
    user_lower = user_message.lower()
    for unsupported_key, display in KNOWN_UNSUPPORTED_CITIES.items():
        if unsupported_key.isascii():
            found = bool(re.search(rf"\b{re.escape(unsupported_key)}\b", lowered))
            in_user = bool(re.search(rf"\b{re.escape(unsupported_key)}\b", user_lower))
        else:
            found = unsupported_key in text
            in_user = unsupported_key in user_message
        if found and not in_user:
            for sentence in re.split(r"[.\n]+", text):
                if unsupported_key in sentence.lower() and env_clue_re.search(sentence):
                    if not NEGATION_PREFIX_RE.search(sentence):
                        return (
                            False,
                            f"Response cited unsupported city '{display}' instead of '{context_summary.city}'.",
                        )

    return True, None


def _to_24h(hour: int, ampm: str | None) -> int | None:
    if not (1 <= hour <= 12) and ampm:
        return None
    if ampm:
        low = ampm.lower()
        if low == "am":
            return 0 if hour == 12 else hour
        return 12 if hour == 12 else hour + 12
    return hour if 0 <= hour <= 23 else None


def _check_forecast_and_timing(
    text: str,
    context_summary: EnvironmentalContextSummary,
    context_data: EnvironmentalContextData | None = None,
) -> tuple[bool, str | None]:
    if FORECAST_STEREOTYPE_RE.search(text):
        return (
            False,
            "Response made an unsupported generalization about morning/evening pollution patterns.",
        )

    for match in SAFETY_GUARANTEE_RE.finditer(text):
        if not _has_negation_before(text, match.start(), window=60):
            return (
                False,
                "Response made an absolute outdoor safety guarantee.",
            )

    if not context_summary.forecast_available or context_summary.best_window is None:
        for match in UNAVAILABLE_FORECAST_CLAIM_RE.finditer(text):
            if not _has_negation_before(text, match.start(), window=70):
                return (
                    False,
                    "Response invented forecast timing windows while forecast data is unavailable.",
                )
    elif context_data is not None and context_data.forecast.hourly:
        hourly = [pt for pt in context_data.forecast.hourly if pt.aqi is not None]
        if hourly:
            tz = _resolve_tz(
                context_summary.timezone or "Asia/Kolkata",
                context_data.forecast.utc_offset_seconds,
            )

            hour_aqi_map: dict[int, list[int]] = {}
            for pt in hourly:
                hr: int | None = None
                if pt.timestamp is not None:
                    aware = pt.timestamp if pt.timestamp.tzinfo is not None else pt.timestamp.replace(tzinfo=UTC)
                    hr = aware.astimezone(tz).hour
                elif pt.time and ":" in pt.time:
                    try:
                        hr = int(pt.time.split(":")[0])
                    except ValueError:
                        hr = None
                if hr is not None and pt.aqi is not None:
                    hour_aqi_map.setdefault(hr, []).append(int(pt.aqi))

            for match in CLAIMED_BEST_WINDOW_RE.finditer(text):
                if _has_negation_before(text, match.start(), window=60) or _is_hypothetical_clause(
                    text, match.start()
                ):
                    continue
                s_raw, e_raw = int(match.group(1)), int(match.group(4))
                s_ampm = match.group(3)
                e_ampm = match.group(6)
                if s_ampm is None:
                    if e_ampm.lower() == "pm" and s_raw in {10, 11} and e_raw in {12, 1, 2}:
                        s_ampm = "am"
                    else:
                        s_ampm = e_ampm
                s_h = _to_24h(s_raw, s_ampm)
                e_h = _to_24h(e_raw, e_ampm)
                if s_h is None or e_h is None:
                    continue

                # Build hour span (handle wrapping up to 6 hours)
                span_hours: list[int] = []
                cur = s_h
                for _ in range(7):
                    span_hours.append(cur)
                    if cur == e_h:
                        break
                    cur = (cur + 1) % 24
                if not span_hours:
                    continue

                span_aqis = [aqi for h in span_hours for aqi in hour_aqi_map.get(h, [])]
                if span_aqis:
                    min_span_aqi = min(span_aqis)
                    avg_span_aqi = sum(span_aqis) / len(span_aqis)
                    if (
                        min_span_aqi > context_summary.best_window.average_aqi + 25
                        and avg_span_aqi > 100
                    ):
                        return (
                            False,
                            f"Response recommended {match.group(1)}{match.group(3) or ''}–{match.group(4)}{match.group(6)} (forecast avg AQI ~{round(avg_span_aqi)}) as cleanest despite lower verified forecast window ({context_summary.best_window.range_label}, avg AQI {context_summary.best_window.average_aqi}).",
                        )

    return _check_date_grounding(
        text,
        context_summary,
        utc_offset_seconds=context_data.forecast.utc_offset_seconds if context_data else 19800,
    )


def _check_health_and_indoor_claims(text: str) -> tuple[bool, str | None]:
    if FALSE_HEPA_CO2_RE.search(text) and not NEGATED_HEPA_CO2_RE.search(text):
        return False, "Response inaccurately implied HEPA filters remove CO2."

    if FALSE_REAL_INDOOR_SENSOR_RE.search(text) and not NEGATED_INDOOR_SENSOR_RE.search(text):
        return False, "Response inaccurately presented simulated indoor data as real home sensors."

    if INDEFINITE_WINDOW_CLOSURE_RE.search(text):
        return False, "Response advised indefinite window closure instead of periodic ventilation."

    for match in MEDICAL_PRESCRIPTION_RE.finditer(text):
        if not _has_negation_before(text, match.start(), window=60):
            return False, "Response included unsupported medical diagnosis or prescription advice."

    return True, None


def validate_chat_response(
    raw_text: str,
    context_summary: EnvironmentalContextSummary,
    *,
    user_message: str = "",
    max_chars: int = 4500,
    context_data: EnvironmentalContextData | None = None,
) -> ValidatedChatOutput:
    if not isinstance(raw_text, str):
        return ValidatedChatOutput(
            is_valid=False,
            text="",
            safety_notes=[],
            rejection_reason="Non-string model output.",
        )

    cleaned, has_leak = _scrub_html_and_secrets(raw_text)
    if has_leak:
        return ValidatedChatOutput(
            is_valid=False,
            text="",
            safety_notes=[],
            rejection_reason="Response contained restricted internal or credential patterns.",
        )

    if len(cleaned) < 12:
        return ValidatedChatOutput(
            is_valid=False,
            text="",
            safety_notes=[],
            rejection_reason="Model output was empty or too short.",
        )

    for ok, reason in (
        _check_health_and_indoor_claims(cleaned),
        _check_aqi_and_categories(cleaned, context_summary),
        _check_station_and_source_grounding(cleaned, context_summary),
        _check_pollutant_grounding(cleaned, context_summary),
        _check_city_grounding(cleaned, context_summary, user_message=user_message),
        _check_forecast_and_timing(cleaned, context_summary, context_data=context_data),
    ):
        if not ok:
            return ValidatedChatOutput(
                is_valid=False,
                text="",
                safety_notes=[],
                rejection_reason=reason or "Response failed environmental grounding validation.",
            )

    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rsplit(" ", 1)[0].rstrip() + "..."

    notes = build_safety_notes(context_summary, user_message=user_message)
    return ValidatedChatOutput(is_valid=True, text=cleaned, safety_notes=notes)


def validate_insight_response(
    raw_text: str,
    context_summary: EnvironmentalContextSummary | None = None,
    *,
    context_data: EnvironmentalContextData | None = None,
) -> ValidatedInsightOutput:
    if not isinstance(raw_text, str) or not raw_text.strip():
        return ValidatedInsightOutput(
            is_valid=False,
            title="",
            insight="",
            recommendations=[],
            rejection_reason="Empty insight output.",
        )

    candidate = raw_text.strip()
    # Strip optional ```json ... ``` fences if Gemini included them
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", candidate, re.DOTALL | re.IGNORECASE)
    if fence_match:
        candidate = fence_match.group(1).strip()

    try:
        parsed = json.loads(candidate)
    except ValueError:
        return ValidatedInsightOutput(
            is_valid=False,
            title="",
            insight="",
            recommendations=[],
            rejection_reason="Malformed JSON insight payload.",
        )

    if not isinstance(parsed, dict):
        return ValidatedInsightOutput(
            is_valid=False,
            title="",
            insight="",
            recommendations=[],
            rejection_reason="Insight payload must be a JSON object.",
        )

    raw_title = str(parsed.get("title") or "Today's Air Quality Insight")
    raw_insight = str(parsed.get("insight") or "")
    raw_recs = parsed.get("recommendations") or []

    title, leak_t = _scrub_html_and_secrets(raw_title)
    insight, leak_i = _scrub_html_and_secrets(raw_insight)
    if leak_t or leak_i or len(insight) < 15:
        return ValidatedInsightOutput(
            is_valid=False,
            title="",
            insight="",
            recommendations=[],
            rejection_reason="Insight text failed safety or completeness checks.",
        )

    recs: list[str] = []
    if isinstance(raw_recs, list):
        for item in raw_recs[:3]:
            cleaned_item, leak_r = _scrub_html_and_secrets(str(item))
            if not leak_r and cleaned_item:
                recs.append(cleaned_item[:140])

    if context_summary is not None:
        combined = "\n".join([title, insight, *recs])
        for ok, reason in (
            _check_health_and_indoor_claims(combined),
            _check_aqi_and_categories(combined, context_summary),
            _check_station_and_source_grounding(combined, context_summary),
            _check_pollutant_grounding(combined, context_summary),
            _check_city_grounding(combined, context_summary),
            _check_forecast_and_timing(combined, context_summary, context_data=context_data),
        ):
            if not ok:
                return ValidatedInsightOutput(
                    is_valid=False,
                    title="",
                    insight="",
                    recommendations=[],
                    rejection_reason=reason or "Insight failed environmental grounding validation.",
                )

    return ValidatedInsightOutput(
        is_valid=True,
        title=title[:80] or "Today's Air Quality Insight",
        insight=insight[:550],
        recommendations=recs,
    )
