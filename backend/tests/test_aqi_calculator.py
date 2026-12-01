import math

import pytest

from app.utils.aqi import (
    calculate_cpcb_aqi,
    compute_pollutant_sub_index,
    compute_rolling_window_averages,
    convert_pollutant_to_cpcb_unit,
    describe_wmo_weather_code,
    get_aqi_category,
)


@pytest.mark.parametrize(
    ("aqi", "expected_label"),
    [
        (0, "Good"),
        (50, "Good"),
        (51, "Satisfactory"),
        (100, "Satisfactory"),
        (101, "Moderate"),
        (200, "Moderate"),
        (201, "Poor"),
        (300, "Poor"),
        (301, "Very Poor"),
        (400, "Very Poor"),
        (401, "Severe"),
        (500, "Severe"),
        (None, "Unavailable"),
    ],
)
def test_cpcb_category_boundaries(aqi: int | None, expected_label: str) -> None:
    assert get_aqi_category(aqi).label == expected_label


@pytest.mark.parametrize(
    ("pm25", "expected_sub_index", "expected_label"),
    [
        (0.0, 0, "Good"),
        (30.0, 50, "Good"),
        (30.4, 50, "Good"),
        (30.5, 51, "Satisfactory"),
        (45.0, 75, "Satisfactory"),
        (60.0, 100, "Satisfactory"),
        (61.0, 101, "Moderate"),
        (90.0, 200, "Moderate"),
        (91.0, 201, "Poor"),
        (120.0, 300, "Poor"),
        (121.0, 301, "Very Poor"),
        (250.0, 400, "Very Poor"),
        (251.0, 401, "Severe"),
        (430.0, 500, "Severe"),
        (600.0, 500, "Severe"),
    ],
)
def test_pm25_cpcb_sub_index_breakpoints(
    pm25: float,
    expected_sub_index: int,
    expected_label: str,
) -> None:
    sub_index = compute_pollutant_sub_index("PM2.5", pm25)
    assert sub_index == expected_sub_index
    assert get_aqi_category(sub_index).label == expected_label


def test_co_and_other_pollutant_sub_indices() -> None:
    assert compute_pollutant_sub_index("CO", 1.0) == 50
    assert compute_pollutant_sub_index("CO", 1.04) == 50
    assert compute_pollutant_sub_index("CO", 1.05) == 51
    assert compute_pollutant_sub_index("CO", 1.1) == 51
    assert compute_pollutant_sub_index("CO", 2.0) == 100
    assert compute_pollutant_sub_index("PM10", 100.0) == 100
    assert compute_pollutant_sub_index("PM10", 250.0) == 200
    assert compute_pollutant_sub_index("NO2", 80.0) == 100
    assert compute_pollutant_sub_index("O3", 168.0) == 200
    assert compute_pollutant_sub_index("SO2", 40.0) == 50


def test_pollutant_unit_conversions_and_invalid_values() -> None:
    # Open-Meteo returns CO in Greek-mu μg/m³; CPCB requires mg/m³.
    co_mg = convert_pollutant_to_cpcb_unit("CO", 1250.0, "μg/m³")
    assert co_mg == pytest.approx(1.25)
    assert convert_pollutant_to_cpcb_unit("CO", 500.0, "ug/m3") == pytest.approx(0.5)
    assert convert_pollutant_to_cpcb_unit("PM2.5", 42.0, "μg/m³") == pytest.approx(42.0)
    assert convert_pollutant_to_cpcb_unit("PM2.5", -1.0, "µg/m³") is None
    assert convert_pollutant_to_cpcb_unit("PM2.5", math.nan, "µg/m³") is None
    assert convert_pollutant_to_cpcb_unit("PM2.5", math.inf, "µg/m³") is None


def test_cpcb_minimum_data_availability_rules() -> None:
    # Fewer than 3 pollutants -> Unavailable
    insufficient_count = calculate_cpcb_aqi({"PM2.5": 45.0, "PM10": 60.0})
    assert insufficient_count.aqi_available is False
    assert insufficient_count.aqi is None
    assert insufficient_count.status == "Unavailable"

    # 3 gaseous pollutants without PM2.5 or PM10 -> Unavailable
    no_particulate = calculate_cpcb_aqi({"NO2": 40.0, "O3": 50.0, "CO": 1.0})
    assert no_particulate.aqi_available is False
    assert no_particulate.aqi is None

    # Valid: >= 3 pollutants including PM2.5 -> Computed from worst sub-index
    valid = calculate_cpcb_aqi({"PM2.5": 45.0, "NO2": 40.0, "CO": 0.8})
    assert valid.aqi_available is True
    assert valid.aqi == 75
    assert valid.status == "Satisfactory"
    assert valid.dominant_pollutant == "PM2.5"


def test_rolling_window_averages_enforce_minimum_hour_capture() -> None:
    series_sufficient = {
        "PM2.5": [40.0] * 16 + [None] * 8,  # 16 valid of 24 -> valid
        "PM10": [80.0] * 15 + [None] * 9,   # 15 valid of 24 -> insufficient
        "NO2": [30.0] * 24,
        "SO2": [10.0] * 24,
        "CO": [None] * 18 + [1.2] * 6,      # 6 valid in last 8 -> valid
        "O3": [None] * 19 + [50.0] * 5,     # 5 valid in last 8 -> insufficient
    }
    averages = compute_rolling_window_averages(series_sufficient, end_index=23, enforce_min_capture=True)
    assert averages["PM2.5"] == pytest.approx(40.0)
    assert averages["PM10"] is None
    assert averages["CO"] == pytest.approx(1.2)
    assert averages["O3"] is None


def test_wmo_weather_code_descriptions() -> None:
    assert describe_wmo_weather_code(0) == "Clear sky"
    assert describe_wmo_weather_code(2) == "Partly cloudy"
    assert describe_wmo_weather_code(95) == "Thunderstorm"
    assert describe_wmo_weather_code(None) == "Unavailable"


@pytest.mark.parametrize(
    ("pollutant", "concentration", "expected"),
    [
        ("PM10", 25.0, 25),
        ("PM10", 50.0, 50),
        ("PM10", 51.0, 51),
        ("PM10", 175.5, 151),
        ("PM10", 350.0, 300),
        ("PM10", 430.0, 400),
        ("PM10", 550.0, 500),
        ("NO2", 40.0, 50),
        ("NO2", 130.5, 151),
        ("NO2", 280.0, 300),
        ("NO2", 900.0, 500),
        ("O3", 50.0, 50),
        ("O3", 100.0, 100),
        ("O3", 188.5, 252),
        ("O3", 748.0, 400),
        ("CO", 0.5, 25),
        ("CO", 6.05, 151),
        ("CO", 17.0, 300),
        ("CO", 55.0, 500),
        ("SO2", 80.0, 100),
        ("SO2", 230.5, 151),
        ("SO2", 800.0, 300),
        ("SO2", 2500.0, 500),
    ],
)
def test_all_pollutant_breakpoint_interpolations_and_clamping(
    pollutant: str,
    concentration: float,
    expected: int,
) -> None:
    assert compute_pollutant_sub_index(pollutant, concentration) == expected


def test_invalid_concentrations_units_and_category_out_of_bounds() -> None:
    assert get_aqi_category(-1).label == "Unknown"
    assert get_aqi_category(501).label == "Unknown"

    assert compute_pollutant_sub_index("UNKNOWN", 50.0) is None
    assert compute_pollutant_sub_index("PM2.5", None) is None
    assert compute_pollutant_sub_index("PM2.5", -0.1) is None
    assert compute_pollutant_sub_index("PM2.5", math.nan) is None
    assert compute_pollutant_sub_index("PM2.5", math.inf) is None

    # Unit conversion edge cases
    assert convert_pollutant_to_cpcb_unit("CO", 1.5, "mg/m³") == pytest.approx(1.5)
    assert convert_pollutant_to_cpcb_unit("PM2.5", 0.05, "mg/m³") == pytest.approx(50.0)
    assert convert_pollutant_to_cpcb_unit("CO", 100.0, "ppm") is None
    assert convert_pollutant_to_cpcb_unit("UNKNOWN", 10.0, "µg/m³") is None
    assert convert_pollutant_to_cpcb_unit("CO", None, "µg/m³") is None
    assert convert_pollutant_to_cpcb_unit("CO", -5.0, "µg/m³") is None


def test_rolling_averages_edge_cases_and_dominant_pollutant_selection() -> None:
    series = {
        "PM2.5": [-5.0, math.nan, None, 40.0, 60.0],  # 2 valid non-negative samples
        "PM10": [100.0] * 5,
        "NO2": [30.0] * 5,
        "O3": [50.0] * 5,
        "CO": [1.0] * 5,
        "SO2": [20.0] * 5,
    }
    # enforce_min_capture=True -> PM2.5/PM10 only have 2/5 hours (<16), CO/O3 have 5 (<6)
    strict_avg = compute_rolling_window_averages(series, end_index=4, enforce_min_capture=True)
    assert all(v is None for v in strict_avg.values())

    # enforce_min_capture=False -> computes from valid non-negative finite samples
    relaxed_avg = compute_rolling_window_averages(series, end_index=4, enforce_min_capture=False)
    assert relaxed_avg["PM2.5"] == pytest.approx(50.0)
    assert relaxed_avg["PM10"] == pytest.approx(100.0)

    # Out-of-bounds index returns None for all pollutants
    oob = compute_rolling_window_averages(series, end_index=99, enforce_min_capture=False)
    assert all(v is None for v in oob.values())

    # Empty/missing values must yield Unavailable, never 0 pollution
    empty_res = calculate_cpcb_aqi({})
    assert empty_res.aqi_available is False
    assert empty_res.aqi is None
    assert empty_res.status == "Unavailable"
    assert empty_res.dominant_pollutant is None

    # Dominant pollutant picks highest sub-index (O3=188.5 rounds to 189 -> 252 > PM2.5=45 -> 75)
    o3_dom = calculate_cpcb_aqi({"PM2.5": 45.0, "PM10": 60.0, "O3": 188.5})
    assert o3_dom.aqi_available is True
    assert o3_dom.aqi == 252
    assert o3_dom.status == "Poor"
    assert o3_dom.dominant_pollutant == "O₃"
