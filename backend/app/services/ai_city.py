from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Literal

from app.schemas.assistant import ChatHistoryTurn
from app.services.demo_data import DEMO_CITIES

CityResolutionStatus = Literal["matched", "ambiguous", "unsupported", "default"]


@dataclass(frozen=True)
class CityResolution:
    status: CityResolutionStatus
    resolved_city: str
    display_city: str
    explicit_in_message: bool
    matched_cities: tuple[str, ...] = ()
    unsupported_query: str | None = None
    used_history: bool = False


# English word-boundary aliases mapped to canonical DEMO_CITIES keys
ENGLISH_CITY_ALIASES: dict[str, tuple[str, ...]] = {
    "kolkata": ("kolkata", "calcutta"),
    "delhi": ("new delhi", "delhi"),
    "mumbai": ("mumbai", "bombay"),
    "bengaluru": ("bengaluru", "bangalore"),
    "chennai": ("chennai", "madras"),
    "hyderabad": ("hyderabad",),
    "pune": ("pune", "poona"),
    "ahmedabad": ("ahmedabad",),
}

# Bengali & Hindi stems (handles inflected forms like কলকাতার, দিল্লিতে, मुंबई में)
INDIC_CITY_STEMS: dict[str, tuple[str, ...]] = {
    "kolkata": ("কলকাতা", "कोलकाता", "कलकत्ता"),
    "delhi": ("দিল্লি", "দিল্লী", "नयी दिल्ली", "नई दिल्ली", "दिल्ली"),
    "mumbai": ("মুম্বই", "মুম্বাই", "বম্বে", "मुंबई", "बंबई"),
    "bengaluru": ("বেঙ্গালুরু", "বাঙ্গালোর", "ব্যাঙ্গালোর", "बेंगलुरु", "बंगलौर", "बैंगलोर"),
    "chennai": ("চেন্নাই", "মাদ্রাজ", "चेन्नई", "मद्रास"),
    "hyderabad": ("হায়দরাবাদ", "হায়দ্রাবাদ", "হায়দরাবাদ", "হায়দ্রাবাদ", "हैदराबाद"),
    "pune": ("পুনে", "পুণে", "पुणे", "पूना"),
    "ahmedabad": ("আহমেদাবাদ", "अहमदाबाद"),
}

# Common non-supported cities in India & worldwide to catch explicit unsupported city queries cleanly
KNOWN_UNSUPPORTED_CITIES: dict[str, str] = {
    "london": "London",
    "paris": "Paris",
    "tokyo": "Tokyo",
    "new york": "New York",
    "singapore": "Singapore",
    "dubai": "Dubai",
    "beijing": "Beijing",
    "shanghai": "Shanghai",
    "dhaka": "Dhaka",
    "karachi": "Karachi",
    "lahore": "Lahore",
    "kathmandu": "Kathmandu",
    "jaipur": "Jaipur",
    "lucknow": "Lucknow",
    "patna": "Patna",
    "kanpur": "Kanpur",
    "varanasi": "Varanasi",
    "surat": "Surat",
    "nagpur": "Nagpur",
    "indore": "Indore",
    "bhopal": "Bhopal",
    "kochi": "Kochi",
    "cochin": "Kochi",
    "thiruvananthapuram": "Thiruvananthapuram",
    "guwahati": "Guwahati",
    "bhubaneswar": "Bhubaneswar",
    "chandigarh": "Chandigarh",
    "noida": "Noida",
    "gurgaon": "Gurugram",
    "gurugram": "Gurugram",
    "faridabad": "Faridabad",
    "ghaziabad": "Ghaziabad",
    "howrah": "Howrah",
    "siliguri": "Siliguri",
    "durgapur": "Durgapur",
    "asansol": "Asansol",
    "ranchi": "Ranchi",
    "visakhapatnam": "Visakhapatnam",
    "লন্ডন": "London",
    "প্যারিস": "Paris",
    "ঢাকা": "Dhaka",
    "জয়পুর": "Jaipur",
    "জয়পুর": "Jaipur",
    "পাটনা": "Patna",
    "শিলিগুড়ি": "Siliguri",
    "হাওড়া": "Howrah",
    "लंदन": "London",
    "पेरिस": "Paris",
    "ढाका": "Dhaka",
    "जयपुर": "Jaipur",
    "लखनऊ": "Lucknow",
    "पटना": "Patna",
    "नोएडा": "Noida",
    "गुरुग्राम": "Gurugram",
}

NON_CITY_PROPER_WORDS: frozenset[str] = frozenset(
    {
        "india",
        "cpcb",
        "aqi",
        "pm",
        "hepa",
        "cadr",
        "ach",
        "co2",
        "co2e",
        "airwise",
        "gemini",
        "open",
        "meteo",
        "cams",
        "today",
        "tomorrow",
        "yesterday",
        "morning",
        "afternoon",
        "evening",
        "night",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
        "english",
        "bengali",
        "hindi",
        "bangla",
        "living",
        "room",
        "bedroom",
        "kitchen",
        "study",
        "i",
    }
)

EXPLICIT_LOCATION_PATTERN = re.compile(
    r"\b(?:in|at|for|of|around|near)\s+([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\b"
)
ENV_CONTEXT_CLUE_PATTERN = re.compile(
    r"\b(aqi|air|pollution|weather|forecast|pm2\.?5|pm10|temperature|rain|wind|walk|run|jog|exercise)\b",
    re.IGNORECASE,
)


def extract_supported_cities(text: str) -> list[str]:
    """Return canonical city keys explicitly mentioned in English, Bengali, or Hindi."""
    if not text:
        return []

    lowered = text.lower()
    matches: list[tuple[int, str]] = []

    for city_key, aliases in ENGLISH_CITY_ALIASES.items():
        for alias in aliases:
            m = re.search(rf"\b{re.escape(alias)}\b", lowered)
            if m:
                matches.append((m.start(), city_key))
                break

    for city_key, stems in INDIC_CITY_STEMS.items():
        if any(k == city_key for _, k in matches):
            continue
        for stem in stems:
            pos = text.find(stem)
            if pos != -1:
                matches.append((pos, city_key))
                break

    matches.sort(key=lambda item: item[0])
    ordered: list[str] = []
    for _, key in matches:
        if key not in ordered:
            ordered.append(key)
    return ordered


def _detect_unsupported_city(text: str) -> str | None:
    lowered = text.lower()
    for key, display in KNOWN_UNSUPPORTED_CITIES.items():
        if key.isascii():
            if re.search(rf"\b{re.escape(key)}\b", lowered):
                return display
        elif key in text:
            return display

    if ENV_CONTEXT_CLUE_PATTERN.search(text):
        for m in EXPLICIT_LOCATION_PATTERN.finditer(text):
            candidate = m.group(1).strip()
            if candidate.lower() not in NON_CITY_PROPER_WORDS:
                return candidate
    return None


def resolve_requested_city(
    *,
    message: str,
    selected_city: str,
    history: list[ChatHistoryTurn] | None = None,
) -> CityResolution:
    """
    Resolve which city context a chat message refers to.
    Prioritizes explicit city in current message (English/Bengali/Hindi),
    checks unsupported/ambiguous requests, then recent history, then saved selected_city.
    """
    matched = extract_supported_cities(message)
    if len(matched) == 1:
        key = matched[0]
        name = DEMO_CITIES[key]["name"]
        return CityResolution(
            status="matched",
            resolved_city=name,
            display_city=name,
            explicit_in_message=True,
            matched_cities=(name,),
        )

    if len(matched) > 1:
        names = tuple(DEMO_CITIES[k]["name"] for k in matched)
        return CityResolution(
            status="ambiguous",
            resolved_city=selected_city,
            display_city=selected_city,
            explicit_in_message=True,
            matched_cities=names,
        )

    unsupported = _detect_unsupported_city(message)
    if unsupported is not None:
        return CityResolution(
            status="unsupported",
            resolved_city=selected_city,
            display_city=unsupported,
            explicit_in_message=True,
            unsupported_query=unsupported,
        )

    if history:
        for turn in reversed(history):
            turn_matches = extract_supported_cities(turn.content)
            if len(turn_matches) == 1:
                key = turn_matches[0]
                name = DEMO_CITIES[key]["name"]
                return CityResolution(
                    status="matched",
                    resolved_city=name,
                    display_city=name,
                    explicit_in_message=False,
                    matched_cities=(name,),
                    used_history=True,
                )

    return CityResolution(
        status="default",
        resolved_city=selected_city,
        display_city=selected_city,
        explicit_in_message=False,
    )
