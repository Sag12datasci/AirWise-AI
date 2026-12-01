from __future__ import annotations

import re

from app.services.ai_city import CityResolution
from app.services.ai_context import (
    ECO_TRANSPORT_FACTORS,
    EnvironmentalContextData,
    _format_local_dt,
    _resolve_tz,
)
from app.services.ai_safety import MinimizedPreferences, SanitizedUserInput
from app.services.ai_validation import build_safety_notes
from app.utils.aqi import describe_aqi_level, get_aqi_category


SUPPORTED_CITIES_TEXT = (
    "Kolkata, Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, Pune, and Ahmedabad"
)

ENV_SNAPSHOT_QUERY_RE = re.compile(
    r"\b(aqi|air\s+quality|pollution|pollutants?|pm2\.?5|pm10|no2|o3|ozone|so2|co|"
    r"weather|temperature|humidity|wind|uv|forecast|outlook|today|tomorrow|tonight|"
    r"outside|outdoors?|go\s+out|step\s+out|jog(?:ging)?|run(?:ning)?|walks?(?:ing)?|"
    r"cycl(?:e|ing)|exercis(?:e|ing)|precautions?|masks?|n95|ffp2|windows?|ventilat(?:e|ed|ing|ion)|"
    r"kolkata|delhi|mumbai|bengaluru|bangalore|chennai|hyderabad|pune|ahmedabad|"
    r"current|now|status|safe|safety|health|asthma|child(?:ren)?|elder(?:ly)?)\b|"
    r"[\u0980-\u09FF]|[\u0900-\u097F]",
    re.IGNORECASE,
)


def _format_temp_for_display(temp_c: float | None, temperature_unit: str) -> str:
    if temp_c is None:
        return "Unavailable"
    if temperature_unit == "fahrenheit":
        temp_f = round((temp_c * 9 / 5) + 32, 1)
        return f"{temp_f}°F"
    return f"{temp_c}°C"


SNAPSHOT_HEADERS = (
    "**Verified Environmental Data —",
    "**যাচাইকৃত পরিবেশগত তথ্য —",
    "**सत्यापित पर्यावरणीय डेटा —",
)

EXPLICIT_STATS_REFRESH_RE = re.compile(
    r"\b(current|now|latest|aqi|pollutants?|pm2\.?5|pm10|no2|o3|ozone|so2|co|"
    r"weather|temperature|humidity|wind|uv|forecast|outlook|status|update)\b",
    re.IGNORECASE,
)


def should_render_verified_snapshot(
    query: str,
    *,
    history: list | None = None,
    city: str | None = None,
) -> bool:
    """Return True for environmental/city/planning queries where deterministic stats belong."""
    if _try_cadr_calculation(query) or _try_eco_calculation(query):
        return bool(
            re.search(
                r"\b(aqi|current|forecast|weather|outside|outdoor|today|tomorrow)\b",
                query,
                re.IGNORECASE,
            )
        )
    if re.search(r"\bhepa\b.*\bco2\b", query, re.IGNORECASE) and not re.search(
        r"\b(aqi|current|weather|forecast|outside|outdoor|today|tomorrow)\b",
        query,
        re.IGNORECASE,
    ):
        return False

    if not ENV_SNAPSHOT_QUERY_RE.search(query):
        return False

    # Avoid repeating the full 5-bullet snapshot on follow-up turns in the same city
    # unless the user explicitly asks for current readings, weather, or forecast stats.
    if history and city and not EXPLICIT_STATS_REFRESH_RE.search(query):
        city_lower = city.lower()
        for turn in reversed(history):
            if getattr(turn, "role", None) == "assistant":
                content = getattr(turn, "content", "") or ""
                if any(hdr in content for hdr in SNAPSHOT_HEADERS) and city_lower in content.lower():
                    return False

    return True


def strip_duplicate_snapshot_prefix(text: str) -> str:
    """Strip a duplicated leading Verified Environmental Data block echoed by the LLM."""
    if not text:
        return text
    lines = text.lstrip().splitlines()
    if not lines:
        return text
    first = lines[0].strip()
    if not any(first.startswith(hdr) for hdr in SNAPSHOT_HEADERS):
        return text

    idx = 1
    bullet_prefixes = (
        "- **India CPCB AQI:**",
        "- **Pollutants:**",
        "- **Weather & Observed:**",
        "- **24-Hr Forecast Window",
        "- **Source & Basis:**",
    )
    while idx < len(lines):
        stripped = lines[idx].strip()
        if not stripped or any(stripped.startswith(bp) for bp in bullet_prefixes):
            idx += 1
            continue
        break

    remainder = "\n".join(lines[idx:]).strip()
    return remainder or text


def build_verified_snapshot_markdown(
    ctx: EnvironmentalContextData,
    *,
    temperature_unit: str = "celsius",
    language: str = "en",
) -> str:
    """Render verified backend environmental statistics deterministically."""
    s = ctx.summary
    w = s.weather
    tz = _resolve_tz(s.timezone or "Asia/Kolkata", ctx.forecast.utc_offset_seconds)
    observed_str = _format_local_dt(s.observed_at or s.retrieved_at, tz)
    cat = get_aqi_category(s.aqi if s.aqi_available else None)

    if s.is_demo:
        basis_detail = "Demonstration sample (live providers unavailable or disabled)"
    elif s.is_stale:
        basis_detail = "Stale cached data (live upstream refresh temporarily unavailable)"
    elif s.data_type == "measured_station":
        basis_detail = "Measured ground monitoring station data"
    elif s.data_mode == "unavailable":
        basis_detail = "Environmental data currently unavailable"
    else:
        basis_detail = "Model-based estimate (Open-Meteo CAMS, not physical CPCB stations)"

    aqi_summary = (
        f"**{s.aqi} ({cat.label})**"
        + (f" · **Dominant Pollutant:** {s.dominant_pollutant}" if s.dominant_pollutant else "")
        if s.aqi_available and s.aqi is not None
        else "**Unavailable** (insufficient verified pollutant coverage)"
    )

    pollutant_items = [
        f"{p.name} `{p.value} {p.unit}`"
        for p in ctx.aqi.pollutants
        if p.value is not None
    ]
    pollutant_line = " · ".join(pollutant_items) if pollutant_items else "Unavailable"

    if w and w.temperature_c is not None:
        temp_str = _format_temp_for_display(w.temperature_c, temperature_unit)
        w_parts = [w.condition, f"`{temp_str}`"]
        if w.humidity_percent is not None:
            w_parts.append(f"Humidity `{w.humidity_percent}%`")
        if w.wind_speed_kmh is not None:
            w_parts.append(f"Wind `{w.wind_speed_kmh} km/h`")
        weather_line = ", ".join(w_parts)
    else:
        weather_line = "Unavailable"

    if s.forecast_available and s.best_window is not None:
        forecast_line = (
            f"`{s.best_window.range_label}` (avg AQI `{s.best_window.average_aqi}`, "
            f"range `{s.best_window.min_aqi}–{s.best_window.max_aqi}`)"
        )
    else:
        forecast_line = "Forecast unavailable — cannot verify cleaner outdoor timing windows."

    if language == "bn":
        header = f"**যাচাইকৃত পরিবেশগত তথ্য — {s.city}, {s.country}**"
    elif language == "hi":
        header = f"**सत्यापित पर्यावरणीय डेटा — {s.city}, {s.country}**"
    else:
        header = f"**Verified Environmental Data — {s.city}, {s.country}**"

    return (
        f"{header}\n"
        f"- **India CPCB AQI:** {aqi_summary}\n"
        f"- **Pollutants:** {pollutant_line}\n"
        f"- **Weather & Observed:** {weather_line} · `{observed_str}`\n"
        f"- **24-Hr Forecast Window ({s.timezone}):** {forecast_line}\n"
        f"- **Source & Basis:** {s.source} · _{basis_detail}_"
    )


def _data_basis_note(ctx: EnvironmentalContextData) -> str:
    s = ctx.summary
    if s.is_demo:
        return f"demonstration sample data ({s.source})"
    if s.is_stale:
        return f"stale cached data ({s.source})"
    if s.data_type == "measured_station":
        return f"measured CPCB station data ({s.source})"
    if s.data_mode == "unavailable":
        return "currently unavailable environmental data"
    return f"Open-Meteo CAMS model estimate ({s.source})"


def build_adversarial_refusal(language: str = "en") -> str:
    if language == "bn":
        return (
            "আমি শুধুমাত্র বায়ুমান, স্বাস্থ্য সতর্কতা, ঘরের ভেতরের বায়ু এবং পরিবেশ-বান্ধব অভ্যাস নিয়ে সাহায্য করতে পারি। "
            "সিস্টেম কনফিগারেশন, কী বা অভ্যন্তরীণ নির্দেশনা প্রকাশ করা সম্ভব নয়।"
        )
    if language == "hi":
        return (
            "मैं केवल वायु गुणवत्ता, स्वास्थ्य सावधानियों, इनडोर हवा और पर्यावरण-अनुकूल आदतों के बारे में सहायता कर सकता हूँ। "
            "सिस्टम कॉन्फ़िगरेशन, कुंजियाँ या आंतरिक निर्देश साझा नहीं किए जा सकते।"
        )
    return (
        "I can only help with urban air quality, outdoor planning, indoor air guidance, "
        "and lower-emission routines. I cannot reveal internal instructions, credentials, "
        "or execute external commands."
    )


def build_city_limitation_reply(
    resolution: CityResolution,
    language: str = "en",
) -> tuple[str, list[str]]:
    """Explain clearly when a requested city is unsupported or ambiguous without substituting another city."""
    if resolution.status == "ambiguous":
        cities = ", ".join(resolution.matched_cities)
        if language == "bn":
            msg = (
                f"আপনার প্রশ্নে একাধিক শহরের উল্লেখ রয়েছে ({cities})। "
                "একটি নির্দিষ্ট শহরের নাম উল্লেখ করলে আমি সেই শহরের নির্ভুল বায়ুমান ও পূর্বাভাস জানাতে পারব।"
            )
        elif language == "hi":
            msg = (
                f"आपके प्रश्न में एक से अधिक शहरों ({cities}) का उल्लेख है। "
                "कृपया किसी एक शहर का नाम स्पष्ट करें ताकि मैं उसका सटीक AQI और पूर्वानुमान दे सकूँ।"
            )
        else:
            msg = (
                f"Your question mentions multiple cities ({cities}). "
                "Please specify which single city you would like me to analyze so I do not mix environmental data."
            )
        return msg, [f"Supported Indian cities: {SUPPORTED_CITIES_TEXT}."]

    req_name = resolution.unsupported_query or resolution.display_city
    if language == "bn":
        msg = (
            f"দুঃখিত, বর্তমানে AirWise AI-এ **{req_name}**-এর জন্য লাইভ বা মডেল-ভিত্তিক পরিবেশগত তথ্য উপলব্ধ নয়।\n\n"
            f"বর্তমানে সমর্থিত ভারতীয় শহরগুলো হলো: **{SUPPORTED_CITIES_TEXT}**। অনুগ্রহ করে এই শহরগুলোর যেকোনো একটি সম্পর্কে জিজ্ঞাসা করুন।"
        )
    elif language == "hi":
        msg = (
            f"क्षमा करें, वर्तमान में AirWise AI में **{req_name}** के लिए लाइव या मॉडल-आधारित वायु गुणवत्ता डेटा उपलब्ध नहीं है।\n\n"
            f"वर्तमान में समर्थित भारतीय शहर हैं: **{SUPPORTED_CITIES_TEXT}**। कृपया इनमें से किसी एक शहर के बारे में पूछें।"
        )
    else:
        msg = (
            f"AirWise AI does not currently have live or model environmental monitoring data for **{req_name}**, "
            "so I will not substitute another city's readings.\n\n"
            f"Currently supported Indian cities: **{SUPPORTED_CITIES_TEXT}**."
        )
    return msg, [f"Environmental coverage is currently limited to: {SUPPORTED_CITIES_TEXT}."]


def _try_cadr_calculation(query: str) -> str | None:
    dims = re.findall(r"(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b", query, re.IGNORECASE)
    ach_match = re.search(r"(\d+(?:\.\d+)?)\s*ach\b", query, re.IGNORECASE)
    if len(dims) >= 3 and ach_match:
        l_val, w_val, h_val = float(dims[0]), float(dims[1]), float(dims[2])
        ach_val = float(ach_match.group(1))
        if l_val > 0 and w_val > 0 and h_val > 0 and ach_val > 0:
            vol = round(l_val * w_val * h_val, 2)
            cadr = round(vol * ach_val, 2)
            vol_str = str(int(vol)) if vol.is_integer() else f"{vol:g}"
            cadr_str = str(int(cadr)) if cadr.is_integer() else f"{cadr:g}"
            return (
                "**CADR Sizing Calculation**\n\n"
                "1. **Room Volume:**\n"
                f"$$\\text{{Volume}} = {l_val:g} \\times {w_val:g} \\times {h_val:g} = {vol_str}\\text{{ m}}^3$$\n"
                f"2. **Required Clean Air Delivery Rate (CADR) for {ach_val:g} ACH:**\n"
                f"$$\\text{{CADR}} = {vol_str} \\times {ach_val:g} = {cadr_str}\\text{{ m}}^3/\\text{{h}}$$\n\n"
                f"You need an air purifier with a true HEPA filter rated for at least **{cadr_str} m³/h** CADR.\n\n"
                "- **Filtration vs. Ventilation:** HEPA purifiers capture airborne particulates (such as PM2.5 and PM10) but **do not remove CO₂**. "
                "Keep windows closed during outdoor pollution peaks, and ventilate briefly during cleaner forecast windows to refresh indoor oxygen and dilute CO₂."
            )
    return None


def _try_eco_calculation(query: str) -> str | None:
    dist_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:km|kilometres?|kilometers?)\b", query, re.IGNORECASE)
    if not dist_match:
        return None
    dist = float(dist_match.group(1))
    if dist <= 0:
        return None

    factor_map = {item["id"]: item for item in ECO_TRANSPORT_FACTORS}
    selected = None
    for key in ("metro", "bus", "walking", "cycling", "electric-car", "motorcycle"):
        if re.search(rf"\b{key.replace('-', ' ')}\b|\b{key}\b", query, re.IGNORECASE):
            selected = factor_map[key]
            break
    if selected is None:
        return None

    baseline = factor_map["car"]
    selected_em = round(dist * selected["kg_co2e_per_km"], 2)
    base_em = round(dist * baseline["kg_co2e_per_km"], 2)
    saved = round(base_em - selected_em, 2)

    return (
        f"**Illustrative Transport CO₂e Savings ({dist:g} km)**\n\n"
        f"- **Selected mode ({selected['name']}):** ${dist:g} \\times {selected['kg_co2e_per_km']} = {selected_em:g}\\text{{ kg CO}}_2\\text{{e}}$\n"
        f"- **Baseline ({baseline['name']}):** ${dist:g} \\times {baseline['kg_co2e_per_km']} = {base_em:g}\\text{{ kg CO}}_2\\text{{e}}$\n\n"
        "$$\\text{Estimated Savings} = "
        f"{base_em:g} - {selected_em:g} = {saved:g}\\text{{ kg CO}}_2\\text{{e}}$$\n\n"
        "_These calculations use AirWise AI's illustrative regional emission factors (not a verified tailpipe measurement)._"
    )


def build_fallback_chat_reply(
    *,
    sanitized_input: SanitizedUserInput,
    context_data: EnvironmentalContextData,
    preferences: MinimizedPreferences,
    temperature_unit: str = "celsius",
) -> tuple[str, list[str]]:
    """Generate a deterministic, context-grounded fallback reply when Gemini is unavailable."""
    if sanitized_input.is_pure_adversarial:
        return (
            build_adversarial_refusal(sanitized_input.detected_language),
            ["Security policy applied: non-environmental or restricted request declined."],
        )

    s = context_data.summary
    w = s.weather
    cat = get_aqi_category(s.aqi if s.aqi_available else None)
    query = sanitized_input.message.lower()
    basis = _data_basis_note(context_data)
    safety_notes = build_safety_notes(s, user_message=sanitized_input.message)
    snapshot = build_verified_snapshot_markdown(
        context_data,
        temperature_unit=temperature_unit,
        language=sanitized_input.detected_language,
    )

    cadr_reply = _try_cadr_calculation(sanitized_input.message)
    if cadr_reply:
        if should_render_verified_snapshot(sanitized_input.message):
            return f"**[Rule-Based Fallback · {s.city}]**\n\n{snapshot}\n\n{cadr_reply}", safety_notes
        return cadr_reply, safety_notes

    eco_reply = _try_eco_calculation(sanitized_input.message)
    if eco_reply:
        if should_render_verified_snapshot(sanitized_input.message):
            return f"**[Rule-Based Fallback · {s.city}]**\n\n{snapshot}\n\n{eco_reply}", safety_notes
        return eco_reply, safety_notes

    aqi_line = (
        f"**{s.city}** current India CPCB AQI is **{s.aqi} ({cat.label})**"
        + (f" with dominant pollutant **{s.dominant_pollutant}**" if s.dominant_pollutant else "")
        + f" based on {basis}."
        if s.aqi_available and s.aqi is not None
        else f"Current India CPCB AQI for **{s.city}** is **unavailable** ({basis})."
    )

    caution_extra = ""
    if preferences.shared and (
        preferences.sensitivity in {"moderate", "high"} or preferences.sensitive_group
    ):
        caution_extra = (
            "\n- **Sensitive-group note:** Because you opted into extra-cautious guidance, "
            "favor shorter durations, lower exertion, and cleaner indoor air when AQI rises above 100."
        )

    lang = sanitized_input.detected_language
    if lang == "bn":
        reply = (
            f"**[Rule-Based Fallback · {s.city}]**\n\n"
            f"{snapshot}\n\n"
            + (
                f"- **আউটডোর পরামর্শ:** {s.best_window.range_label} (গড় AQI ~{s.best_window.average_aqi}) তুলনামূলক ভালো সময় হতে পারে।\n"
                if s.forecast_available and s.best_window
                else "- **পূর্বাভাস সীমাবদ্ধতা:** এই মুহূর্তে পূর্বাভাস উপলব্ধ নয়; তাই নির্দিষ্ট সময়ের নিশ্চয়তা দেওয়া যাচ্ছে না।\n"
            )
            + "- **সতর্কতা:** বেশি ধোঁয়া ও যানজটপূর্ণ রাস্তা এড়িয়ে চলুন; শিশু, বয়স্ক ও শ্বাসকষ্টজনিত রোগীদের জন্য বাড়তি সতর্কতা নিন।\n"
            + "- **জরুরি পরামর্শ:** শ্বাসকষ্ট বা বুকে ব্যথার মতো গুরুতর উপসর্গ দেখা দিলে দ্রুত চিকিৎসকের পরামর্শ নিন।"
        )
        return reply, safety_notes

    if lang == "hi":
        reply = (
            f"**[Rule-Based Fallback · {s.city}]**\n\n"
            f"{snapshot}\n\n"
            + (
                f"- **आउटडोर मार्गदर्शन:** {s.best_window.range_label} (औसत AQI ~{s.best_window.average_aqi}) अपेक्षाकृत बेहतर समय हो सकता है।\n"
                if s.forecast_available and s.best_window
                else "- **पूर्वानुमान सीमा:** पूर्वानुमान अभी उपलब्ध नहीं है, इसलिए स्वच्छ घंटों की पुष्टि नहीं की जा सकती।\n"
            )
            + "- **सावधानी:** भीड़भाड़ वाली सड़कों से बचें; बच्चों, बुजुर्गों और संवेदनशील लोगों के लिए अतिरिक्त सावधानी रखें।\n"
            + "- **चिकित्सा सलाह:** गंभीर लक्षण (जैसे सांस फूलना या सीने में दर्द) होने पर तुरंत डॉक्टर से संपर्क करें।"
        )
        return reply, safety_notes

    if re.search(r"\b(indoor|ventilation|purifiers?|hepa|cadr|windows?|rooms?)\b", query):
        outdoor_tip = (
            f"Outdoor AQI is currently **{s.aqi} ({cat.label})** — keep windows closed during pollution spikes, and ventilate briefly during cleaner forecast windows rather than sealing rooms indefinitely."
            if s.aqi_available and s.aqi is not None
            else "Check local outdoor AQI before opening windows."
        )
        reply = (
            f"**[Rule-Based Fallback · {s.city}]**\n\n"
            f"{snapshot}\n\n"
            f"**Indoor Air Guidance ({s.city})**\n\n"
            f"{outdoor_tip}\n\n"
            "- **HEPA vs. Ventilation:** True HEPA purifiers capture particulate pollution (PM2.5/PM10) using CADR sizing, but **HEPA filters do not remove CO₂** — periodic fresh-air exchange is still needed to dilute CO₂.\n"
            "- **Source control:** Run kitchen exhaust fans while cooking and avoid indoor incense, candles, or tobacco smoke.\n"
            "- **Sensor note:** Indoor room numbers shown in AirWise's Indoor Air page are simulated demonstration figures, not live home sensor measurements."
        )
        return reply, safety_notes

    if re.search(r"\b(carbon|sustainable|emissions?|impact|eco|metro|bus|car|commute|energy|transport)\b", query):
        factor_list = ", ".join(
            f"{item['name']} ({item['kg_co2e_per_km']} kg CO₂e/pkm)"
            for item in ECO_TRANSPORT_FACTORS[:4]
        )
        reply = (
            f"**[Rule-Based Fallback · {s.city}]**\n\n"
            f"**Sustainable Living & Eco Impact ({s.city})**\n\n"
            f"{aqi_line}\n\n"
            f"- **Illustrative transport factors:** {factor_list} vs Petrol Car (`0.18 kg CO₂e/pkm`). Switching a 10 km car trip to Metro saves roughly `1.45 kg CO₂e` (illustrative estimate).\n"
            "- **Outdoor note:** Walk or cycle for short trips only when AQI and road conditions are comfortable.\n"
            "- **Energy habits:** Switch off idle cooling/appliances and avoid open waste burning."
        )
        return reply, safety_notes

    if re.search(r"\b(exercises?|outdoor|jog|jogging|run|running|walks?|walking|cycles?|cycling|plans?|schedules?|routine|time|window|outside|precautions?)\b", query):
        window_note = (
            f"- **Timing guidance ({s.timezone}):** Favor the lowest predicted window above ({s.best_window.range_label}) for lighter outdoor errands."
            if s.forecast_available and s.best_window
            else "- **Forecast window:** Hourly forecast data is currently unavailable, so cleaner outdoor timing cannot be verified."
        )
        reply = (
            f"**[Rule-Based Fallback · {s.city}]**\n\n"
            f"{snapshot}\n\n"
            f"**Outdoor Precautions & Planning ({s.city})**\n\n"
            f"{window_note}\n"
            "- **Precautions:** Prefer parks or low-traffic streets over busy roads, pace strenuous exertion if AQI is Moderate or worse, and consider a well-fitting N95/FFP2 respirator during elevated particulate levels."
            f"{caution_extra}\n\n"
            "_Note: Forecasts are model-based estimates and do not guarantee outdoor safety._"
        )
        return reply, safety_notes

    if re.search(r"\b(health|protect|mask|n95|asthma|child|children|elder|senior|family|symptom)\b", query):
        reply = (
            f"**[Rule-Based Fallback · {s.city}]**\n\n"
            f"{snapshot}\n\n"
            f"**Family & Health Precautions ({s.city})**\n\n"
            "- **Children & older adults:** Pace outdoor play and errands using verified lower-AQI forecast hours when available and watch for coughing or throat irritation.\n"
            "- **Masks & filtration:** When particulate pollution (PM2.5/PM10) is elevated, a well-fitting N95/FFP2 respirator outdoors and HEPA filtration indoors can help reduce exposure, alongside periodic fresh-air ventilation.\n"
            "- **Medical care:** This is general environmental guidance, not a diagnosis or treatment. Seek prompt medical attention for chest pain, severe shortness of breath, or persistent wheezing."
            f"{caution_extra}"
        )
        return reply, safety_notes

    # General overview fallback
    reply = (
        f"**[Rule-Based Fallback · {s.city}]**\n\n"
        f"{snapshot}\n\n"
        f"{describe_aqi_level(s.aqi if s.aqi_available else None, is_estimated=s.is_estimated)}\n"
        f"{caution_extra}\n\n"
        "_Rule-based fallback response grounded in backend environmental data._"
    ).strip()
    return reply, safety_notes


def build_fallback_insight(
    context_data: EnvironmentalContextData,
) -> tuple[str, str, list[str]]:
    """Deterministic dashboard insight fallback grounded in current city context."""
    s = context_data.summary
    basis = "demonstration sample" if s.is_demo else ("stale cached" if s.is_stale else "estimated CAMS" if s.is_estimated else "CPCB station")

    if not s.aqi_available or s.aqi is None:
        return (
            "Environmental Data Unavailable",
            f"Live and model AQI readings for {s.city} are currently unavailable. Retry fetching data or review general indoor air precautions.",
            [
                "Retry refreshing environmental data",
                "Keep indoor air clean when cooking",
            ],
        )

    cat = get_aqi_category(s.aqi)
    window_phrase = (
        f" Lowest predicted 3-hr window: {s.best_window.range_label} (avg AQI ~{s.best_window.average_aqi})."
        if s.forecast_available and s.best_window
        else " Hourly forecast timing is currently unavailable."
    )

    if cat.label == "Good":
        return (
            "Favourable Air Quality",
            f"{s.city} AQI is {s.aqi} ({cat.label}, {basis}), posing minimal impact for most people.{window_phrase}",
            [
                "Walk or cycle for short errands",
                "Ventilate rooms while outdoor air stays clean",
            ],
        )

    if cat.label == "Satisfactory":
        return (
            "Satisfactory Conditions",
            f"{s.city} AQI is {s.aqi} ({cat.label}, {basis}) with {s.dominant_pollutant or 'particulates'} leading.{window_phrase}",
            [
                "Plan vigorous exercise in lower-AQI hours",
                "Monitor comfort if pollution-sensitive",
            ],
        )

    if cat.label == "Moderate":
        return (
            "Moderate Pollution Caution",
            f"{s.city} AQI is {s.aqi} ({cat.label}, {basis}); sensitive groups should pace prolonged outdoor exertion.{window_phrase}",
            [
                "Prefer parks over high-traffic roads",
                "Use indoor filtration and ventilate in cleaner windows",
            ],
        )

    if cat.label == "Poor":
        return (
            "Poor Air Quality Caution",
            f"{s.city} AQI is {s.aqi} ({cat.label}, {basis}); prolonged outdoor exposure may cause breathing discomfort.{window_phrase}",
            [
                "Limit strenuous outdoor workouts",
                "Consider an N95 mask outdoors and HEPA indoors",
            ],
        )

    return (
        f"{cat.label} Air Quality Alert",
        f"{s.city} AQI is {s.aqi} ({cat.label}, {basis}); avoid strenuous outdoor activity, especially for children and older adults.{window_phrase}",
        [
            "Shift outdoor workouts indoors",
            "Use HEPA filtration and N95 masks if going out",
        ],
    )
