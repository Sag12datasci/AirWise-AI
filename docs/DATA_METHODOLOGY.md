# Environmental Data & Calculation Methodology

This document details AirWise AI's environmental data sources, India CPCB-style AQI computations, forecasting logic, indoor air sizing, transport emission estimates, and clearly labelled synthetic demonstration datasets.

> **Transparency Principle:** AirWise AI never presents model estimates as physical ground monitoring stations, never presents simulated indoor metrics as real home sensors, and never presents synthetic analytics series as historical regulatory archives.

---

## A. Air Quality & Weather Data Sources

| Data Layer | Primary Source | Optional / Fallback Source | Data Classification |
| :--- | :--- | :--- | :--- |
| **Outdoor Pollutants & Forecasts** | **Open-Meteo Air Quality API** (Copernicus Atmosphere Monitoring Service — **CAMS** global/regional atmospheric model, ~40 km resolution) | **CPCB / data.gov.in** (when `AQI_API_KEY` is configured and returns valid stations); otherwise **Demo Fallback** (`DEMO_CITIES`) if live providers are offline/disabled | `model_estimate` / `model_forecast` (Open-Meteo CAMS) or `measured_station` (CPCB) |
| **Map Points** | **CPCB / data.gov.in** stations (if keyed) OR 5-point **Open-Meteo CAMS** grid (`center`, `±0.4°` lat/lon, deduplicated by snapped grid cell) | None (returns empty `points=[]`, `unavailable` rather than inventing stations) | `measured_station` or `model_grid` |
| **Current Weather** | **Open-Meteo Weather Forecast API** (`temperature_2m`, `relative_humidity_2m`, `wind_speed_10m`, `weather_code`, `uv_index`) | **Demo Fallback** (`DEMO_CITIES`) | `model_estimate` |
| **City Reference Metadata** | **Open-Meteo Geocoding API** (GeoNames / CC BY 4.0) | Static verified city catalog | `reference_metadata` |

### Model Estimates vs. Ground-Station Observations

- **Open-Meteo CAMS Model Estimates:** Represent grid-cell atmospheric model outputs (~40 km spatial resolution). They are continuous across space and time but do **not** capture hyperlocal roadside spikes or industrial point sources the way a physical Continuous Ambient Air Quality Monitoring Station (CAAQMS) does.
- **Optional CPCB Integration (`backend/app/providers/cpcb.py`):** When `AQI_API_KEY` is configured, AirWise AI queries `https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` (`limit=200`, `filters[city]=<CityName>`). Station pollutant averages (`PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `OZONE`/`O3`) are parsed from IST timestamps, validated against CPCB availability rules, and aggregated across reporting stations. If `AQI_API_KEY` is unset or no valid station meets CPCB minimum pollutant rules, AirWise AI seamlessly uses Open-Meteo CAMS and labels every response `Estimated · Open-Meteo CAMS`.

---

## B. India CPCB-Style AQI Methodology

Implemented in [`backend/app/utils/aqi.py`](../backend/app/utils/aqi.py) and mirrored for UI classification in [`frontend/src/utils/aqi.js`](../frontend/src/utils/aqi.js).

### 1. Monitored Pollutants, Units & Averaging Windows

| Pollutant | CPCB Unit | Averaging Window | Minimum Valid Hours (per window) | Precision (`ROUND_HALF_UP`) |
| :--- | :--- | :--- | :--- | :--- |
| **PM2.5** | `µg/m³` | 24-hour trailing | 16 of 24 | 0 decimals (integer) |
| **PM10** | `µg/m³` | 24-hour trailing | 16 of 24 | 0 decimals |
| **NO₂** | `µg/m³` | 24-hour trailing | 16 of 24 | 0 decimals |
| **SO₂** | `µg/m³` | 24-hour trailing | 16 of 24 | 0 decimals |
| **O₃** | `µg/m³` | 8-hour trailing | 6 of 8 | 0 decimals |
| **CO** | `mg/m³` | 8-hour trailing | 6 of 8 | 1 decimal |

**Unit Conversion:** Open-Meteo returns `carbon_monoxide` in `µg/m³`. `convert_pollutant_to_cpcb_unit()` converts `µg/m³` to `mg/m³` by dividing by `1000.0`. Micro-symbol variants (`μ` U+03BC and `µ` U+00B5) are normalized consistently.

### 2. Official CPCB Breakpoint Table

| Category | AQI (`I_lo–I_hi`) | PM2.5 (`µg/m³`) | PM10 (`µg/m³`) | NO₂ (`µg/m³`) | O₃ (`µg/m³`) | CO (`mg/m³`) | SO₂ (`µg/m³`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Good** | `0–50` | `0–30` | `0–50` | `0–40` | `0–50` | `0.0–1.0` | `0–40` |
| **Satisfactory** | `51–100` | `31–60` | `51–100` | `41–80` | `51–100` | `1.1–2.0` | `41–80` |
| **Moderate** | `101–200` | `61–90` | `101–250` | `81–180` | `101–168` | `2.1–10.0` | `81–380` |
| **Poor** | `201–300` | `91–120` | `251–350` | `181–280` | `169–208` | `10.1–17.0` | `381–800` |
| **Very Poor** | `301–400` | `121–250` | `351–430` | `281–400` | `209–748` | `17.1–34.0` | `801–1600` |
| **Severe** | `401–500` | `251–430` | `431–500` | `401–800` | `749–800` | `34.1–50.0` | `1601–2400` |

### 3. Linear Interpolation & Sub-Index Calculation

After rounding concentration $C_p$ using `ROUND_HALF_UP` to the pollutant's `precision_digits`, the sub-index $I_p$ in matching bracket $[BP_{lo}, BP_{hi}]$ is computed as:

$$I_p = \text{round}\left(\frac{I_{hi} - I_{lo}}{BP_{hi} - BP_{lo}} \cdot (C_p - BP_{lo}) + I_{lo}\right)$$

Values above the top breakpoint clamp at `500`.

### 4. Overall AQI, Dominant Pollutant & Availability Rules

Following CPCB NAQI rules (`calculate_cpcb_aqi`):
- **Minimum Valid Data Rule:** At least **3 pollutants** must have valid sub-indices, and **at least one** of those must be **`PM2.5` or `PM10`**.
- **Unavailable Handling:** If fewer than 3 pollutants meet the minimum capture threshold (or neither PM2.5 nor PM10 is available), `aqi_available` is set to `false`, `aqi` is `null`, and `status` is `"Unavailable"` rather than falling back to an incomplete instantaneous average when hourly data exists.
- **Overall AQI & Dominant Pollutant:** $\text{AQI} = \max_p (I_p)$, and `dominant_pollutant` is the pollutant with the highest sub-index.

### 5. Methodological Limitations

- **NH₃ and Pb Excluded:** CPCB's full 8-pollutant list includes `NH₃` and `Pb`, which are omitted because Open-Meteo CAMS does not provide standardized surface `NH₃` and `Pb` concentrations globally.
- **Model vs. Regulatory Index:** Applying CPCB breakpoints to CAMS model fields yields an **estimated CPCB-style AQI**, not an official regulatory compliance reading.

---

## C. Forecast Methodology

Implemented in [`backend/app/providers/open_meteo.py`](../backend/app/providers/open_meteo.py), [`backend/app/services/ai_context.py`](../backend/app/services/ai_context.py), and [`frontend/src/utils/plannerUtils.js`](../frontend/src/utils/plannerUtils.js).

- **Hourly Forecasts (Next 24 Hours):** Open-Meteo is queried with `past_days=1`, `forecast_days=5`, `timezone="auto"`. For each future hour $t$, trailing 24-hour/8-hour rolling averages (requiring 16/24 and 6/8 valid hours) are computed across the continuous `past + forecast` series to derive the predicted CPCB-style AQI.
- **Five-Day Outlook:** Groups hourly slots by city-local calendar date (up to 5 days starting today). For each day, requires `>= 16` valid hours per pollutant; uses the daily mean for 24-hour pollutants (`PM2.5`, `PM10`, `NO₂`, `SO₂`) and the **maximum of contiguous 8-hour rolling means** (with `>= 6/8` valid hours) for `CO` and `O₃`.
- **Lowest Predicted AQI Window:** Both backend (`compute_best_activity_window`) and frontend (`getBestActivityWindow`) scan consecutive 3-hour forecast slices with complete numeric AQI values and select the slice with the lowest arithmetic mean AQI. Cross-midnight windows are explicitly labelled (`crossesMidnight`).
- **City-Local Timestamps:** Coordinates resolve to city-local timezones (e.g., `Asia/Kolkata`, UTC+05:30) using `ZoneInfo` on the backend and `Intl.DateTimeFormat` on the frontend.
- **Forecast Uncertainty:** Atmospheric dispersion models carry increasing uncertainty over multi-day horizons due to wind shifts, boundary-layer inversions, rainfall, and unmodelled local emissions (traffic, biomass burning, construction dust). A low predicted AQI window indicates *relatively lower modelled pollution*, never a guarantee of risk-free conditions.

---

## D. Indoor Air Methodology

Implemented in [`frontend/src/data/indoorData.js`](../frontend/src/data/indoorData.js), [`frontend/src/components/indoor/PurifierRecommendations.jsx`](../frontend/src/components/indoor/PurifierRecommendations.jsx), and [`frontend/src/components/indoor/VentilationAdvice.jsx`](../frontend/src/components/indoor/VentilationAdvice.jsx).

- **Simulated Room Readings:** Indoor metrics (`Living Room` AQI 42 / PM2.5 12 µg/m³ / CO₂ 680 ppm, `Bedroom` AQI 35 / PM2.5 9 µg/m³ / CO₂ 820 ppm, `Kitchen` AQI 112 / PM2.5 65 µg/m³ / CO₂ 950 ppm, `Study Room` AQI 48 / PM2.5 14 µg/m³ / CO₂ 740 ppm) and `hourlyTrend` are **simulated demonstration values** (`isDemo: true`), explicitly badged as `Demo`. They are not connected to physical home sensors.
- **CADR Calculation:** Estimates required Clean Air Delivery Rate in $\text{m}^3/\text{h}$ from user-entered room dimensions ($L, W, H$ in metres) and target Air Changes per Hour ($\text{ACH} \in \{3, 4, 5, 6\}$):

$$\text{Room Volume} = L \times W \times H \quad (\text{m}^3)$$
$$\text{Estimated Target CADR} = \lceil \text{Room Volume} \times \text{ACH} \rceil \quad (\text{m}^3/\text{h})$$

- **Ventilation Comparison:** Fetches current outdoor `PM2.5` for the selected city from `/api/v1/aqi/current` and compares `outdoorPM25 < room.pm25`, clearly labelling the outdoor source (`Estimated · Open-Meteo CAMS`, `Live · CPCB Station`, `Demo Fallback`, or `Unavailable`).
- **Limits of Particle Filtration:** AirWise AI explicitly notes in UI and AI prompts that **HEPA filtration removes airborne particles (`PM2.5`, `PM10`) only—it does NOT remove `CO₂` or gaseous pollutants**, and `PM2.5` alone cannot determine whether opening windows is safe.

---

## E. Eco Impact Methodology

Implemented in [`frontend/src/data/ecoData.js`](../frontend/src/data/ecoData.js), [`frontend/src/utils/ecoUtils.js`](../frontend/src/utils/ecoUtils.js), and mirrored in [`backend/app/services/ai_context.py`](../backend/app/services/ai_context.py).

### Illustrative Transport Emission Factors (`kg CO₂e / passenger-km`)

| Mode ID | Display Name | Illustrative Factor (`kg CO₂e / passenger-km`) |
| :--- | :--- | :--- |
| `walking` | Walking | `0.000` |
| `cycling` | Cycling | `0.000` |
| `metro` | Metro | `0.035` |
| `bus` | Public Bus | `0.065` |
| `electric-car` | Electric Car | `0.090` |
| `motorcycle` | Motorcycle | `0.110` |
| `car` | Petrol Car (default baseline) | `0.180` |

### Formulas

For trip distance $d > 0$ km, selected mode factor $f_{\text{sel}}$, and baseline mode factor $f_{\text{base}}$:

$$\text{Trip Emissions} = d \times f_{\text{sel}} \quad (\text{kg CO}_2\text{e})$$
$$\text{Baseline Emissions} = d \times f_{\text{base}} \quad (\text{kg CO}_2\text{e})$$
$$\text{Estimated Avoided Emissions} = \text{Baseline Emissions} - \text{Trip Emissions}$$
$$\text{Reduction (\%)} = \begin{cases} \dfrac{\text{Estimated Avoided Emissions}}{\text{Baseline Emissions}} \times 100, & \text{if } \text{Baseline Emissions} > 0 \\ \text{null}, & \text{otherwise} \end{cases}$$

### Scope & Assumptions

- **Operational vs. Lifecycle Emissions:** Walking and cycling are assigned `0.0 kg CO₂e/pkm` under a **direct operational tailpipe/traction emissions assumption**. These illustrative factors do **not** model full lifecycle emissions (vehicle manufacturing, battery production, road infrastructure, food energy, or time-of-day regional electricity grid carbon intensity).
- **Regional Factors:** As noted in `ecoData.js`, these are illustrative comparative factors intended for educational awareness and should be replaced with verified regional emission inventories for formal carbon accounting.

---

## F. Historical Analytics Methodology

Implemented in [`frontend/src/data/analyticsData.js`](../frontend/src/data/analyticsData.js) and [`frontend/src/utils/analyticsUtils.js`](../frontend/src/utils/analyticsUtils.js).

- **Synthetic Demonstration Dataset:** `generateHistoricalData()` generates **720 hourly records** (30 days backward from midnight local time) using deterministic diurnal Gaussian morning (`09:00`) and evening (`19:00`) peaks plus sinusoidal variation (`sin(i * 0.17)`, `cos(i * 0.09)`), with `isDemo: true` on every record.
- **Explicit Distinction:** These series are **not** genuine historical monitoring records from CPCB or Open-Meteo archives; the Analytics page displays a `Demo` badge and CSV exports tag the `Data Source` column as `"Synthetic Demo Data"`.
- **Aggregation:**
  - `filterHistoricalData`: Slices the trailing `24`, `168` (`7d`), or `720` (`30d`) hourly records.
  - `calculateAQIStatistics`: Computes rounded mean, min, max, and count of hours with `0 <= aqi <= 50`.
  - `calculateAQIDistribution`: Classifies records into the 6 India CPCB brackets and calculates percentages.
  - `prepareAQIChartData` / `preparePollutantChartData`: Plots hourly points for `24h`, and aggregates by local calendar date (`YYYY-MM-DD`) for `7d` and `30d`.
  - `calculateHourlyPatterns`: Groups records into `00:00–23:00` buckets to compute mean AQI by hour of day.

---

## Official Technical References & Attributions

1. **Central Pollution Control Board (CPCB), India:** *National Air Quality Index (NAQI)* (Control of Urban Pollution Series: CUPS/82/2014-15) — pollutant breakpoints, 24h/8h averaging rules, minimum 16/24-hr and 6/8-hr capture, and 3-pollutant (including PM2.5/PM10) availability rules.
2. **Open-Meteo Air Quality API:** [https://open-meteo.com/en/docs/air-quality-api](https://open-meteo.com/en/docs/air-quality-api) — Copernicus Atmosphere Monitoring Service (CAMS) atmospheric composition data, licensed under **CC BY 4.0**.
3. **Open-Meteo Weather & Geocoding APIs:** [https://open-meteo.com/en/docs](https://open-meteo.com/en/docs) and [https://open-meteo.com/en/docs/geocoding-api](https://open-meteo.com/en/docs/geocoding-api) (**CC BY 4.0** / GeoNames).
4. **Open Data Portal India (`data.gov.in`):** Real-time Air Quality Index dataset from CPCB monitoring stations (optional integration via `AQI_API_KEY`).
5. **OpenStreetMap:** Map tiles (`© OpenStreetMap contributors`, [https://www.openstreetmap.org/copyright](https://www.openstreetmap.org/copyright)).
