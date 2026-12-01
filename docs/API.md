# AirWise AI — REST API Reference

Base prefix: `/api/v1` (default local development origin: `http://127.0.0.1:8000`).

> **Note on Example Responses:** All numeric readings, timestamps, and replies shown in examples below are **illustrative demonstration samples** matching the exact Pydantic schemas in `backend/app/schemas/`. They do not represent live current measurements.

---

## Interactive API Documentation (Swagger / ReDoc)

- **Development & Test (`APP_ENV=development` or `test`):**
  - Swagger UI: `GET /docs`
  - ReDoc: `GET /redoc`
  - OpenAPI JSON schema: `GET /openapi.json`
- **Production (`APP_ENV=production`):** `/docs`, `/redoc`, and `/openapi.json` are **disabled** (`docs_url=None`, `redoc_url=None`, `openapi_url=None`) to minimize public API surface exposure.

---

## Global Headers, Limits & Error Format

- **Request Body Cap:** `SecurityAndLimitMiddleware` enforces a streaming body limit of `65536` bytes (`64 KB`, configurable via `MAX_REQUEST_BODY_BYTES`). Exceeding it returns `413 PAYLOAD_TOO_LARGE`.
- **Rate Limiting:** Per-client-IP sliding window (`AIRateLimiter`, resolved from `request.client.host`, ignoring unverified `X-Forwarded-For`):
  - Environment endpoints (`/locations`, `/aqi/*`, `/weather/*`): `60` requests / `60s` (`15` / `60s` for invalid city queries).
  - Assistant endpoints (`/assistant/chat`, `/assistant/insight`): `20` requests / `60s`.
  - Exceeding limits returns `429 RATE_LIMIT_EXCEEDED` with a `Retry-After` header (in seconds).
- **Security Headers:** All API JSON responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`, and `Cache-Control: no-store` on `/api/v1/assistant/chat` and `/api/v1/health`.
- **Standard Error Schema (`ErrorResponse`):**

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Environmental data is unavailable for 'Jaipur'. Available cities: Kolkata, Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, Pune, Ahmedabad.",
    "details": []
  }
}
```

Common error codes: `BAD_REQUEST` (`400`), `NOT_FOUND` (`404`), `PAYLOAD_TOO_LARGE` (`413`), `VALIDATION_ERROR` (`422`), `RATE_LIMIT_EXCEEDED` (`429`), `INTERNAL_SERVER_ERROR` (`500`).

---

## 1. Health & Readiness

### `GET /api/v1/health` and `GET /api/v1/ready`

Returns service liveness/readiness, active environmental providers, and Gemini integration status (without exposing any secret keys).

- **Parameters:** None
- **Caching:** `Cache-Control: no-store`
- **Rate Limit:** None

**Example Request:**
```bash
curl -s http://127.0.0.1:8000/api/v1/health
```

**Example Response (`200 OK` — Illustrative):**
```json
{
  "status": "ok",
  "readiness": "ready",
  "service": "AirWise AI API",
  "version": "1.0.0",
  "environment": "development",
  "timestamp": "2026-12-01T16:30:00Z",
  "is_demo_mode": false,
  "integrations": {
    "aqi_provider": "open-meteo-air-quality",
    "weather_provider": "open-meteo-weather",
    "geocoding_provider": "open-meteo-geocoding",
    "ai_provider": "google-gemini",
    "ai_configured": true,
    "ai_available": true,
    "ai_mode": "generative",
    "ai_model": "gemini-3.5-flash-lite",
    "ai_status_reason": null
  }
}
```

When `GEMINI_API_KEY` is unset, `ai_provider` reports `"airwise-rule-engine"`, `ai_configured` is `false`, `ai_mode` is `"fallback"`, and `ai_model` is `null`.

---

## 2. Supported Locations

### `GET /api/v1/locations`

Lists the 8 supported Indian monitoring cities with coordinates, timezone, and elevation resolved via Open-Meteo Geocoding API (falling back to the verified static catalog if offline).

- **Parameters:** None
- **Rate Limit:** `60` req / `60s`
- **Caching:** Geocode cache `86400s` (24 hours) per city (`AsyncTTLCache`, `GEOCODE_CACHE_TTL_SECONDS`).
- **Provenance:** `data_type` is `"reference_metadata"` (or `"demonstration"` if `ENABLE_LIVE_PROVIDERS=false`).

**Example Request:**
```bash
curl -s http://127.0.0.1:8000/api/v1/locations
```

**Example Response (`200 OK` — Illustrative):**
```json
{
  "locations": [
    {
      "id": "kolkata",
      "name": "Kolkata",
      "country": "India",
      "state": "West Bengal",
      "latitude": 22.5626,
      "longitude": 88.363,
      "timezone": "Asia/Kolkata",
      "elevation": 14.0,
      "is_demo": false,
      "source": "Open-Meteo Geocoding API"
    }
  ],
  "total": 8,
  "metadata": {
    "is_demo": false,
    "is_live": false,
    "is_estimated": false,
    "is_stale": false,
    "data_mode": "live",
    "data_type": "reference_metadata",
    "freshness": "fresh",
    "source": "Open-Meteo Geocoding API",
    "attribution": "City coordinates verified via Open-Meteo Geocoding API (GeoNames / CC BY 4.0).",
    "aqi_standard": "India CPCB",
    "aqi_calculation_note": null,
    "averaging_window": null,
    "observed_at": null,
    "retrieved_at": "2026-12-01T16:30:00Z",
    "cache_expires_at": null,
    "cache_hit": false,
    "disclaimer": "Supported Indian monitoring cities with provider-verified reference coordinates."
  }
}
```

---

## 3. Current AQI

### `GET /api/v1/aqi/current`

Returns current India CPCB-style AQI (or CPCB station reading if `AQI_API_KEY` is configured and valid stations report), pollutant concentrations, sub-indices, and provenance metadata.

- **Query Parameters:**
  - `city` (string, optional, default `"Kolkata"`): `1–80` characters matching `^[A-Za-z0-9\s\-\.\,']{1,80}$`. Supported names: `Kolkata`, `Delhi`, `Mumbai`, `Bengaluru` (alias `Bangalore`), `Chennai`, `Hyderabad`, `Pune`, `Ahmedabad`.
- **Rate Limit:** `60` req / `60s` (`15` / `60s` on invalid city).
- **Caching:** Fresh TTL `600s` (`ENV_CACHE_TTL_SECONDS`), stale grace TTL `3600s` (`ENV_STALE_TTL_SECONDS`), in-flight deduplicated.
- **Provenance:**
  - CPCB configured + valid stations: `data_type="measured_station"`, `data_mode="live"`, `is_live=true`.
  - Open-Meteo CAMS: `data_type="model_estimate"`, `data_mode="estimated"`, `is_estimated=true`.
  - Stale cache: `data_mode="stale"`, `is_stale=true`.
  - Fallback sample: `data_mode="demonstration"`, `is_demo=true`.

**Example Request:**
```bash
curl -s "http://127.0.0.1:8000/api/v1/aqi/current?city=Kolkata"
```

**Example Response (`200 OK` — Illustrative Demonstration Sample):**
```json
{
  "city": "Kolkata",
  "country": "India",
  "latitude": 22.5726,
  "longitude": 88.3639,
  "aqi": 111,
  "aqi_available": true,
  "status": "Moderate",
  "color": "#E8C547",
  "dominant_pollutant": "O₃",
  "description": "Air quality is Moderate (estimated CPCB-style AQI); people with respiratory or heart conditions should pace outdoor exertion.",
  "pollutants": [
    { "name": "PM2.5", "value": 42.1, "unit": "µg/m³", "averaging_period": "24-hr", "sub_index": 70 },
    { "name": "PM10", "value": 68.4, "unit": "µg/m³", "averaging_period": "24-hr", "sub_index": 68 },
    { "name": "NO₂", "value": 24.5, "unit": "µg/m³", "averaging_period": "24-hr", "sub_index": 31 },
    { "name": "O₃", "value": 108.0, "unit": "µg/m³", "averaging_period": "8-hr", "sub_index": 111 },
    { "name": "CO", "value": 0.65, "unit": "mg/m³", "averaging_period": "8-hr", "sub_index": 33 },
    { "name": "SO₂", "value": 11.2, "unit": "µg/m³", "averaging_period": "24-hr", "sub_index": 14 }
  ],
  "sub_indices": { "PM2.5": 70, "PM10": 68, "NO2": 31, "O3": 111, "CO": 33, "SO2": 14 },
  "available_pollutant_count": 6,
  "observed_at": "2026-12-01T16:00:00Z",
  "metadata": {
    "is_demo": false,
    "is_live": false,
    "is_estimated": true,
    "is_stale": false,
    "data_mode": "estimated",
    "data_type": "model_estimate",
    "freshness": "fresh",
    "source": "Open-Meteo Air Quality API (Copernicus CAMS)",
    "attribution": "Air quality & weather model data by Open-Meteo.com (CC BY 4.0) using Copernicus Atmosphere Monitoring Service (CAMS) and national weather services.",
    "aqi_standard": "India CPCB",
    "aqi_calculation_note": "Estimated CPCB-style AQI computed from Open-Meteo CAMS model concentrations using official India CPCB breakpoints.",
    "averaging_window": "24-hr rolling (PM2.5, PM10, NO2, SO2) & 8-hr rolling (CO, O3)",
    "observed_at": "2026-12-01T16:00:00Z",
    "retrieved_at": "2026-12-01T16:30:00Z",
    "cache_expires_at": "2026-12-01T16:40:00Z",
    "cache_hit": false,
    "disclaimer": "Estimated India CPCB-style AQI derived from Copernicus CAMS atmospheric model data via Open-Meteo (not an official CPCB ground station measurement)."
  }
}
```

**Error Responses:** `404 NOT_FOUND` (unsupported city), `422 VALIDATION_ERROR` (blank/invalid characters), `429 RATE_LIMIT_EXCEEDED`.

---

## 4. AQI Forecasts

### `GET /api/v1/aqi/forecast`

Returns hourly rolling CPCB-style AQI forecasts (up to 24 hours) and a 5-day daily outlook in the city's local timezone.

- **Query Parameters:**
  - `city` (string, optional, default `"Kolkata"`): `1–80` chars.
  - `hours` (integer, optional, default `12`): must satisfy `1 <= hours <= 24`.
- **Rate Limit & Caching:** Same as `/aqi/current` (shares `aq_cache` per city).
- **Provenance:** `data_mode="forecast"`, `data_type="model_forecast"`, `is_estimated=true` (or `stale` / `demonstration` / `unavailable`).

**Example Request:**
```bash
curl -s "http://127.0.0.1:8000/api/v1/aqi/forecast?city=Delhi&hours=3"
```

**Example Response (`200 OK` — Illustrative Demonstration Sample):**
```json
{
  "city": "Delhi",
  "country": "India",
  "timezone": "Asia/Kolkata",
  "utc_offset_seconds": 19800,
  "hours_requested": 3,
  "hourly": [
    {
      "time": "22:00",
      "date": "2026-12-01",
      "timestamp": "2026-12-01T16:30:00Z",
      "aqi": 224,
      "status": "Poor",
      "color": "#F39C42",
      "pm2_5": 102.4,
      "pm10": 164.0
    }
  ],
  "daily": [
    {
      "day": "Today",
      "date": "2026-12-01",
      "aqi": 218,
      "status": "Poor",
      "color": "#F39C42",
      "dominant_pollutant": "PM2.5"
    }
  ],
  "generated_at": "2026-12-01T16:00:00Z",
  "metadata": {
    "is_demo": false,
    "is_live": false,
    "is_estimated": true,
    "is_stale": false,
    "data_mode": "forecast",
    "data_type": "model_forecast",
    "freshness": "fresh",
    "source": "Open-Meteo Air Quality API (Copernicus CAMS)",
    "attribution": "Air quality & weather model data by Open-Meteo.com (CC BY 4.0) using Copernicus Atmosphere Monitoring Service (CAMS) and national weather services.",
    "aqi_standard": "India CPCB",
    "aqi_calculation_note": "Hourly and 5-day CPCB-style AQI forecasts derived from Open-Meteo CAMS atmospheric model forecasts.",
    "averaging_window": "24-hr rolling (PM2.5, PM10, NO2, SO2) & 8-hr rolling (CO, O3)",
    "observed_at": "2026-12-01T16:00:00Z",
    "retrieved_at": "2026-12-01T16:30:00Z",
    "cache_expires_at": "2026-12-01T16:40:00Z",
    "cache_hit": true,
    "disclaimer": "Model-based hourly & daily CPCB-style AQI forecast via Open-Meteo CAMS (not an official CPCB regulatory forecast)."
  }
}
```

---

## 5. Current Weather

### `GET /api/v1/weather/current`

Returns current modelled meteorological conditions (temperature in °C, relative humidity %, 10m wind speed km/h, UV index, WMO weather code, and readable condition).

- **Query Parameters:** `city` (string, optional, default `"Kolkata"`, `1–80` chars).
- **Rate Limit & Caching:** `60` req / `60s`; `weather_cache` `600s` fresh / `3600s` stale.

**Example Request:**
```bash
curl -s "http://127.0.0.1:8000/api/v1/weather/current?city=Mumbai"
```

**Example Response (`200 OK` — Illustrative Demonstration Sample):**
```json
{
  "city": "Mumbai",
  "country": "India",
  "temperature_c": 29.0,
  "humidity_percent": 72,
  "wind_speed_kmh": 16.0,
  "uv_index": 6.0,
  "weather_code": 1,
  "condition": "Mainly clear",
  "observed_at": "2026-12-01T16:15:00Z",
  "metadata": {
    "is_demo": false,
    "is_live": false,
    "is_estimated": true,
    "is_stale": false,
    "data_mode": "estimated",
    "data_type": "model_estimate",
    "freshness": "fresh",
    "source": "Open-Meteo Weather Forecast API",
    "attribution": "Air quality & weather model data by Open-Meteo.com (CC BY 4.0) using Copernicus Atmosphere Monitoring Service (CAMS) and national weather services.",
    "aqi_standard": "India CPCB",
    "observed_at": "2026-12-01T16:15:00Z",
    "retrieved_at": "2026-12-01T16:30:00Z",
    "cache_expires_at": "2026-12-01T16:40:00Z",
    "cache_hit": false,
    "disclaimer": "Model-based current weather conditions from Open-Meteo Weather Forecast API (CC BY 4.0); not a physical weather station measurement."
  }
}
```

---

## 6. Map Data

### `GET /api/v1/aqi/map`

Returns either genuine CPCB monitoring stations (when `AQI_API_KEY` is configured and returns stations) or up to 5 deduplicated Open-Meteo CAMS model-grid points around the city (`center` and `±0.4°` latitude/longitude offsets). Never fabricates station coordinates when providers fail (`points=[]`, `data_mode="unavailable"`).

- **Query Parameters:** `city` (string, optional, default `"Kolkata"`, `1–80` chars).
- **Rate Limit & Caching:** `60` req / `60s`; `map_cache` `600s` fresh / `3600s` stale.

**Example Request:**
```bash
curl -s "http://127.0.0.1:8000/api/v1/aqi/map?city=Kolkata"
```

**Example Response (`200 OK` — Illustrative Demonstration Sample):**
```json
{
  "city": "Kolkata",
  "country": "India",
  "center": [22.5626, 88.363],
  "zoom": 9,
  "points": [
    {
      "id": "kolkata-grid-1",
      "name": "Kolkata · City Grid Center",
      "point_type": "model_grid",
      "latitude": 22.6,
      "longitude": 88.4,
      "aqi": 111,
      "aqi_available": true,
      "status": "Moderate",
      "color": "#E8C547",
      "pm25": 42.1,
      "pm10": 68.4,
      "dominant_pollutant": "O₃",
      "source": "Open-Meteo Air Quality API (Copernicus CAMS)",
      "observed_at": "2026-12-01T16:00:00Z"
    }
  ],
  "total": 5,
  "metadata": {
    "is_demo": false,
    "is_live": false,
    "is_estimated": true,
    "is_stale": false,
    "data_mode": "estimated",
    "data_type": "model_grid",
    "freshness": "fresh",
    "source": "Open-Meteo Air Quality API (Copernicus CAMS)",
    "attribution": "Air quality & weather model data by Open-Meteo.com (CC BY 4.0) using Copernicus Atmosphere Monitoring Service (CAMS) and national weather services.",
    "aqi_standard": "India CPCB",
    "aqi_calculation_note": "Estimated CPCB-style AQI computed across Open-Meteo CAMS ~40 km model grid cells (not physical ground monitoring stations).",
    "observed_at": "2026-12-01T16:00:00Z",
    "retrieved_at": "2026-12-01T16:30:00Z",
    "cache_expires_at": "2026-12-01T16:40:00Z",
    "cache_hit": false,
    "disclaimer": "Open-Meteo Copernicus CAMS model-grid estimates around the selected city. Not physical CPCB monitoring stations."
  }
}
```

---

## 7. AI Chat

### `POST /api/v1/assistant/chat`

Generates a context-grounded environmental reply via Google Gemini (`google-genai`), validated against backend readings, with automatic fallback to `airwise-rule-engine` when Gemini is unconfigured, busy, fails, or fails grounding validation.

- **Rate Limit:** `20` requests / `60s` per peer IP.
- **Concurrency & Deduplication:** Max `5` concurrent Gemini calls (`AI_MAX_CONCURRENT_REQUESTS`); identical concurrent requests are coalesced (`InFlightDeduplicator`).
- **Headers:** `Cache-Control: no-store`.
- **Request Body (`AssistantChatRequest`):**
  - `message` (string, required, `1–1000` non-whitespace chars)
  - `city` (string, optional, default `"Kolkata"`, `1–80` chars)
  - `preferences_consent` (boolean, optional, default `false`) — backend ignores health preferences unless `true`
  - `sensitivity` (`"general" | "moderate" | "high"`, default `"general"`)
  - `outdoor_activity` (`"low" | "moderate" | "high"`, default `"moderate"`)
  - `sensitive_group` (boolean, default `false`)
  - `planned_activity` (string | null, max `120` chars)
  - `planned_time` (string | null, max `40` chars)
  - `language` (`"auto" | "en" | "bn" | "hi"`, default `"auto"`)
  - `temperature_unit` (`"celsius" | "fahrenheit"`, default `"celsius"`)
  - `conversation_id` (string | null, `^[A-Za-z0-9_-]{1,64}$`)
  - `history` (list of `{ "role": "user" | "assistant", "content": string (1–1500) }`, max `12` items; backend keeps latest `ai_max_history_turns=8`)

**Example Request:**
```bash
curl -s -X POST http://127.0.0.1:8000/api/v1/assistant/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "When is the lowest predicted AQI window in Kolkata today?",
    "city": "Kolkata",
    "preferences_consent": false,
    "language": "auto",
    "temperature_unit": "celsius",
    "history": []
  }'
```

**Example Response (`200 OK` — Illustrative Demonstration Sample):**
```json
{
  "reply": "### Lowest Predicted Outdoor Window\nBased on the 24-hour Open-Meteo CAMS forecast for Kolkata, the lowest predicted 3-hour rolling window is **1 Dec, 10:00 PM to 2 Dec, 12:00 AM** (average AQI **98**, Satisfactory)...",
  "city": "Kolkata",
  "provider": "google-gemini",
  "model": "gemini-3.5-flash-lite",
  "is_demo": false,
  "is_generative": true,
  "is_fallback": false,
  "mode": "gemini-generative",
  "fallback_reason": null,
  "context_summary": {
    "city": "Kolkata",
    "country": "India",
    "timezone": "Asia/Kolkata",
    "aqi": 111,
    "aqi_available": true,
    "aqi_status": "Moderate",
    "dominant_pollutant": "O₃",
    "data_mode": "estimated",
    "data_type": "model_estimate",
    "freshness": "fresh",
    "source": "Open-Meteo Air Quality API (Copernicus CAMS)",
    "observed_at": "2026-12-01T16:00:00Z",
    "retrieved_at": "2026-12-01T16:30:00Z",
    "is_demo": false,
    "is_estimated": true,
    "is_stale": false,
    "pollutants_count": 6,
    "forecast_available": true
  },
  "data_source": "Open-Meteo Air Quality API (Copernicus CAMS)",
  "data_timestamp": "2026-12-01T16:00:00Z",
  "data_freshness": "fresh",
  "preferences_shared": false,
  "safety_notes": [
    "AQI and weather metrics are Copernicus CAMS / Open-Meteo model estimates, not physical CPCB station measurements."
  ],
  "disclaimer": "AI-generated response grounded in backend environmental data. Estimates and forecasts are informational and not medical advice.",
  "timestamp": "2026-12-01T16:30:05Z"
}
```

**Error Responses:** `413 PAYLOAD_TOO_LARGE` (>64 KB), `422 VALIDATION_ERROR` (blank message, >1000 chars, invalid `conversation_id`, >12 history items), `429 RATE_LIMIT_EXCEEDED`.

---

## 8. Dashboard Insights

### `GET /api/v1/assistant/insight`

Returns a concise structured title, 2-sentence summary, and 2 short recommendations for the Dashboard **AI Insight** card using Gemini structured JSON output (or deterministic fallback).

- **Query Parameters:**
  - `city` (string, optional, default `"Kolkata"`, `1–80` chars)
  - `refresh` (boolean, optional, default `false`) — bypasses fresh cache when `true` (subject to rate limiting)
- **Rate Limit:** `20` req / `60s` per peer IP (only consumed on cache miss or `refresh=true`; serves stale cache on `429` when `refresh=false`).
- **Caching:** `900s` (15 minutes) for generative insights; `<= 60s` for fallback insights.

**Example Request:**
```bash
curl -s "http://127.0.0.1:8000/api/v1/assistant/insight?city=Kolkata"
```

**Example Response (`200 OK` — Illustrative Demonstration Sample):**
```json
{
  "city": "Kolkata",
  "country": "India",
  "timezone": "Asia/Kolkata",
  "title": "Moderate Ozone-Driven Air Quality",
  "insight": "Kolkata's estimated India CPCB AQI is 111 (Moderate), with O₃ as the dominant pollutant based on Open-Meteo CAMS model data. Sensitive individuals should pace intense outdoor exertion until the lower-AQI window tonight.",
  "recommendations": [
    "Plan strenuous walks during the lowest predicted AQI window",
    "Pace outdoor exertion if you experience respiratory sensitivity"
  ],
  "provider": "google-gemini",
  "model": "gemini-3.5-flash-lite",
  "is_generative": true,
  "is_fallback": false,
  "mode": "gemini-generative",
  "fallback_reason": null,
  "cached": false,
  "cache_expires_at": "2026-12-01T16:45:00Z",
  "data_source": "Open-Meteo Air Quality API (Copernicus CAMS)",
  "data_timestamp": "2026-12-01T16:00:00Z",
  "data_freshness": "fresh",
  "data_mode": "estimated",
  "context_summary": { "...": "same EnvironmentalContextSummary schema as /assistant/chat" },
  "disclaimer": "AI-generated insight grounded in backend environmental data. Estimates and forecasts do not guarantee outdoor safety.",
  "generated_at": "2026-12-01T16:30:02Z"
}
```
