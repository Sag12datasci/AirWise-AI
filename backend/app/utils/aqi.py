from __future__ import annotations

import math
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Mapping


@dataclass(frozen=True)
class AQICategory:
    label: str
    min_aqi: int
    max_aqi: int
    color: str


# Official India CPCB AQI brackets aligned with frontend/src/utils/aqi.js.
AQI_CATEGORIES: tuple[AQICategory, ...] = (
    AQICategory(label="Good", min_aqi=0, max_aqi=50, color="#65B741"),
    AQICategory(label="Satisfactory", min_aqi=51, max_aqi=100, color="#A3C853"),
    AQICategory(label="Moderate", min_aqi=101, max_aqi=200, color="#E8C547"),
    AQICategory(label="Poor", min_aqi=201, max_aqi=300, color="#F39C42"),
    AQICategory(label="Very Poor", min_aqi=301, max_aqi=400, color="#E65B50"),
    AQICategory(label="Severe", min_aqi=401, max_aqi=500, color="#982C45"),
)

UNAVAILABLE_CATEGORY = AQICategory(
    label="Unavailable",
    min_aqi=-1,
    max_aqi=-1,
    color="#94A3B8",
)


@dataclass(frozen=True)
class PollutantBreakpoint:
    bp_lo: float
    bp_hi: float
    i_lo: int
    i_hi: int


@dataclass(frozen=True)
class PollutantSpec:
    key: str
    display_name: str
    cpcb_unit: str
    averaging_hours: int
    min_required_hours: int
    precision_digits: int
    breakpoints: tuple[PollutantBreakpoint, ...]


# Official CPCB National Air Quality Index (NAQI) breakpoint tables.
CPCB_POLLUTANT_SPECS: dict[str, PollutantSpec] = {
    "PM2.5": PollutantSpec(
        key="PM2.5",
        display_name="PM2.5",
        cpcb_unit="µg/m³",
        averaging_hours=24,
        min_required_hours=16,
        precision_digits=0,
        breakpoints=(
            PollutantBreakpoint(0, 30, 0, 50),
            PollutantBreakpoint(31, 60, 51, 100),
            PollutantBreakpoint(61, 90, 101, 200),
            PollutantBreakpoint(91, 120, 201, 300),
            PollutantBreakpoint(121, 250, 301, 400),
            PollutantBreakpoint(251, 430, 401, 500),
        ),
    ),
    "PM10": PollutantSpec(
        key="PM10",
        display_name="PM10",
        cpcb_unit="µg/m³",
        averaging_hours=24,
        min_required_hours=16,
        precision_digits=0,
        breakpoints=(
            PollutantBreakpoint(0, 50, 0, 50),
            PollutantBreakpoint(51, 100, 51, 100),
            PollutantBreakpoint(101, 250, 101, 200),
            PollutantBreakpoint(251, 350, 201, 300),
            PollutantBreakpoint(351, 430, 301, 400),
            PollutantBreakpoint(431, 500, 401, 500),
        ),
    ),
    "NO2": PollutantSpec(
        key="NO2",
        display_name="NO₂",
        cpcb_unit="µg/m³",
        averaging_hours=24,
        min_required_hours=16,
        precision_digits=0,
        breakpoints=(
            PollutantBreakpoint(0, 40, 0, 50),
            PollutantBreakpoint(41, 80, 51, 100),
            PollutantBreakpoint(81, 180, 101, 200),
            PollutantBreakpoint(181, 280, 201, 300),
            PollutantBreakpoint(281, 400, 301, 400),
            PollutantBreakpoint(401, 800, 401, 500),
        ),
    ),
    "O3": PollutantSpec(
        key="O3",
        display_name="O₃",
        cpcb_unit="µg/m³",
        averaging_hours=8,
        min_required_hours=6,
        precision_digits=0,
        breakpoints=(
            PollutantBreakpoint(0, 50, 0, 50),
            PollutantBreakpoint(51, 100, 51, 100),
            PollutantBreakpoint(101, 168, 101, 200),
            PollutantBreakpoint(169, 208, 201, 300),
            PollutantBreakpoint(209, 748, 301, 400),
            PollutantBreakpoint(749, 800, 401, 500),
        ),
    ),
    "CO": PollutantSpec(
        key="CO",
        display_name="CO",
        cpcb_unit="mg/m³",
        averaging_hours=8,
        min_required_hours=6,
        precision_digits=1,
        breakpoints=(
            PollutantBreakpoint(0.0, 1.0, 0, 50),
            PollutantBreakpoint(1.1, 2.0, 51, 100),
            PollutantBreakpoint(2.1, 10.0, 101, 200),
            PollutantBreakpoint(10.1, 17.0, 201, 300),
            PollutantBreakpoint(17.1, 34.0, 301, 400),
            PollutantBreakpoint(34.1, 50.0, 401, 500),
        ),
    ),
    "SO2": PollutantSpec(
        key="SO2",
        display_name="SO₂",
        cpcb_unit="µg/m³",
        averaging_hours=24,
        min_required_hours=16,
        precision_digits=0,
        breakpoints=(
            PollutantBreakpoint(0, 40, 0, 50),
            PollutantBreakpoint(41, 80, 51, 100),
            PollutantBreakpoint(81, 380, 101, 200),
            PollutantBreakpoint(381, 800, 201, 300),
            PollutantBreakpoint(801, 1600, 301, 400),
            PollutantBreakpoint(1601, 2400, 401, 500),
        ),
    ),
}

POLLUTANT_ORDER: tuple[str, ...] = ("PM2.5", "PM10", "NO2", "O3", "CO", "SO2")

WMO_WEATHER_CODES: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Light snowfall",
    73: "Moderate snowfall",
    75: "Heavy snowfall",
    77: "Snow grains",
    80: "Light rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Light snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


@dataclass(frozen=True)
class CPCBCalculationResult:
    aqi: int | None
    status: str
    color: str
    dominant_pollutant: str | None
    sub_indices: dict[str, int]
    aqi_available: bool
    reason: str | None = None


def _round_half_up(value: float, digits: int) -> float:
    quant = Decimal("1") if digits == 0 else Decimal(f"1e-{digits}")
    rounded = Decimal(str(value)).quantize(quant, rounding=ROUND_HALF_UP)
    return float(rounded)


def get_aqi_category(aqi: int | None) -> AQICategory:
    """Classify an AQI integer using India CPCB thresholds."""
    if aqi is None:
        return UNAVAILABLE_CATEGORY
    for category in AQI_CATEGORIES:
        if category.min_aqi <= aqi <= category.max_aqi:
            return category
    return AQICategory(label="Unknown", min_aqi=-1, max_aqi=-1, color="#94A3B8")


def describe_wmo_weather_code(code: int | None) -> str:
    """Translate a WMO weather interpretation code into a readable label."""
    if code is None:
        return "Unavailable"
    return WMO_WEATHER_CODES.get(code, f"Weather code {code}")


def normalize_unit_string(unit: str | None) -> str:
    """Normalize micro-symbol variants (U+03BC vs U+00B5) and whitespace."""
    if not unit:
        return ""
    return unit.strip().replace("μ", "µ").lower()


def convert_pollutant_to_cpcb_unit(
    pollutant_key: str,
    value: float | None,
    source_unit: str | None = None,
) -> float | None:
    """Convert a pollutant reading into the official CPCB unit for that pollutant."""
    if value is None or not isinstance(value, (int, float)):
        return None
    if not math.isfinite(value) or value < 0:
        return None

    spec = CPCB_POLLUTANT_SPECS.get(pollutant_key)
    if spec is None:
        return None

    norm_source = normalize_unit_string(source_unit)
    norm_target = normalize_unit_string(spec.cpcb_unit)

    if not norm_source or norm_source == norm_target:
        return float(value)

    if norm_target == "mg/m³" and norm_source in {"µg/m³", "ug/m3", "µg/m3"}:
        return float(value) / 1000.0

    if norm_target == "µg/m³" and norm_source in {"mg/m³", "mg/m3"}:
        return float(value) * 1000.0

    if norm_target == "µg/m³" and norm_source in {"ug/m3", "µg/m3"}:
        return float(value)

    if norm_target == "mg/m³" and norm_source in {"mg/m3", "mg/m³"}:
        return float(value)

    return None


def compute_pollutant_sub_index(
    pollutant_key: str,
    concentration: float | None,
) -> int | None:
    """Compute the India CPCB sub-index (0-500) for a concentration in CPCB units."""
    spec = CPCB_POLLUTANT_SPECS.get(pollutant_key)
    if spec is None or concentration is None:
        return None
    if not isinstance(concentration, (int, float)) or not math.isfinite(concentration):
        return None
    if concentration < 0:
        return None

    rounded_cp = _round_half_up(float(concentration), spec.precision_digits)

    for bracket in spec.breakpoints:
        if rounded_cp <= bracket.bp_hi:
            span = bracket.bp_hi - bracket.bp_lo
            if span <= 0:
                return bracket.i_lo
            raw_index = (
                (bracket.i_hi - bracket.i_lo)
                / span
                * (rounded_cp - bracket.bp_lo)
                + bracket.i_lo
            )
            clamped = max(bracket.i_lo, min(bracket.i_hi, int(_round_half_up(raw_index, 0))))
            return clamped

    return 500


def compute_rolling_window_averages(
    hourly_series: Mapping[str, list[float | None]],
    end_index: int,
    enforce_min_capture: bool = True,
) -> dict[str, float | None]:
    """Compute CPCB-aligned 24-hr or 8-hr trailing averages ending at `end_index`."""
    averages: dict[str, float | None] = {}
    for key in POLLUTANT_ORDER:
        spec = CPCB_POLLUTANT_SPECS[key]
        values = hourly_series.get(key)
        if not values or end_index < 0 or end_index >= len(values):
            averages[key] = None
            continue

        start_index = max(0, end_index - spec.averaging_hours + 1)
        window = [
            v
            for v in values[start_index : end_index + 1]
            if v is not None and isinstance(v, (int, float)) and math.isfinite(v) and v >= 0
        ]

        required = spec.min_required_hours if enforce_min_capture else 1
        if len(window) < required:
            averages[key] = None
        else:
            averages[key] = sum(window) / len(window)
    return averages


def calculate_cpcb_aqi(
    concentrations_cpcb: Mapping[str, float | None],
) -> CPCBCalculationResult:
    """
    Calculate overall India CPCB AQI from CPCB-unit pollutant concentrations.

    Official CPCB availability rule:
    - At least 3 pollutants must have valid readings.
    - At least one of those valid pollutants must be PM2.5 or PM10.
    """
    sub_indices: dict[str, int] = {}
    for key in POLLUTANT_ORDER:
        val = concentrations_cpcb.get(key)
        sub_index = compute_pollutant_sub_index(key, val)
        if sub_index is not None:
            sub_indices[key] = sub_index

    has_particulate = ("PM2.5" in sub_indices) or ("PM10" in sub_indices)
    if len(sub_indices) < 3 or not has_particulate:
        missing_reason = (
            "Insufficient pollutant data to compute India CPCB AQI "
            "(requires at least 3 pollutants including PM2.5 or PM10)."
        )
        return CPCBCalculationResult(
            aqi=None,
            status=UNAVAILABLE_CATEGORY.label,
            color=UNAVAILABLE_CATEGORY.color,
            dominant_pollutant=None,
            sub_indices=sub_indices,
            aqi_available=False,
            reason=missing_reason,
        )

    dominant_key = max(sub_indices, key=lambda item: sub_indices[item])
    overall_aqi = sub_indices[dominant_key]
    category = get_aqi_category(overall_aqi)
    dominant_display = CPCB_POLLUTANT_SPECS[dominant_key].display_name

    return CPCBCalculationResult(
        aqi=overall_aqi,
        status=category.label,
        color=category.color,
        dominant_pollutant=dominant_display,
        sub_indices=sub_indices,
        aqi_available=True,
        reason=None,
    )


def describe_aqi_level(aqi: int | None, is_estimated: bool = False) -> str:
    """Provide honest, concise India CPCB AQI status guidance."""
    if aqi is None:
        return "AQI is currently unavailable due to insufficient verified pollutant measurements."
    basis = "estimated CPCB-style AQI" if is_estimated else "measured CPCB AQI"
    category = get_aqi_category(aqi)
    guidance = {
        "Good": f"Air quality is Good ({basis}), posing minimal impact for most people.",
        "Satisfactory": f"Air quality is Satisfactory ({basis}); sensitive individuals may experience minor discomfort.",
        "Moderate": f"Air quality is Moderate ({basis}); people with respiratory or heart conditions should pace outdoor exertion.",
        "Poor": f"Air quality is Poor ({basis}); prolonged outdoor exposure may cause breathing discomfort.",
        "Very Poor": f"Air quality is Very Poor ({basis}); limit outdoor exertion and consider filtered indoor air.",
        "Severe": f"Air quality is Severe ({basis}); avoid outdoor physical activity and minimize exposure.",
    }
    return guidance.get(category.label, f"AQI classification: {category.label} ({basis}).")
