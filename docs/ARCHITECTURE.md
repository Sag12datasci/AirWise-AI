# AirWise AI — Architecture Documentation

This document describes the implemented software architecture, component responsibilities, data flows, safety boundaries, and operational trade-offs of **AirWise AI** (`Urban Air Quality Assistant`).

---

## 1. Overall System Architecture

AirWise AI uses a decoupled two-tier architecture:

1. **Frontend Single-Page Application (React 19 + Vite 8):** Renders 8 client-routed views, manages user preferences and personal records in browser `localStorage`, enforces client-side theme/accessibility/sanitization rules, and communicates exclusively with the FastAPI backend over REST JSON (`/api/v1/*`).
2. **Backend API & Intelligence Service (FastAPI + Python 3.14):** Acts as the trusted boundary for upstream environmental APIs, India CPCB AQI calculations, server-side API credentials (`GEMINI_API_KEY`, `AQI_API_KEY`), caching, rate limiting, prompt isolation, AI output validation, and deterministic rule-based fallbacks.

```mermaid
flowchart LR
    subgraph Client["Browser Client (React 19 SPA)"]
        Router["React Router + lazyWithRetry"]
        Ctx["SettingsContext & Provider"]
        Pages["8 Feature Pages"]
        Hooks["useEnvironmentData Hooks"]
        Notif["notificationEngine.js"]
        Store[("Browser localStorage<br/>(Device-Local Only)")]
        Api["apiClient.js & assistantService.js"]

        Router --> Pages
        Ctx <--> Pages
        Ctx <--> Store
        Pages <--> Store
        Pages --> Hooks
        Hooks --> Api
        Pages --> Notif
        Notif <--> Store
    end

    subgraph Server["FastAPI Backend (/api/v1)"]
        MW["SecurityAndLimitMiddleware<br/>+ CORS + Error Handlers"]
        Endpoints["health.py · environment.py · assistant.py"]
        EnvSvc["EnvironmentService"]
        AqiCalc["CPCB AQI Engine (utils/aqi.py)"]
        Cache[("AsyncTTLCache<br/>+ InFlightDeduplicator")]
        AiSvc["AssistantService"]
        AiGuard["ai_safety · ai_city · ai_context<br/>ai_validation · ai_fallback"]
        Limiter["AIRateLimiter (Per-IP)"]

        MW --> Endpoints
        Endpoints --> EnvSvc
        Endpoints --> AiSvc
        EnvSvc --> AqiCalc
        EnvSvc --> Cache
        EnvSvc --> Limiter
        AiSvc --> EnvSvc
        AiSvc --> AiGuard
        AiSvc --> Limiter
        AiSvc --> Cache
    end

    subgraph Upstream["Allowlisted External Services"]
        OM["Open-Meteo APIs<br/>Air Quality (CAMS) · Weather · Geocoding"]
        CPCB["CPCB / data.gov.in<br/>(Optional via AQI_API_KEY)"]
        Gemini["Google Gemini API<br/>(Optional via GEMINI_API_KEY)"]
    end

    Api <-->|"HTTP(S) JSON"| MW
    EnvSvc -->|"ResilientHttpClient (HTTPS allowlist)"| OM
    EnvSvc -->|"ResilientHttpClient (HTTPS allowlist)"| CPCB
    AiSvc -->|"google-genai SDK"| Gemini
```

---

## 2. Frontend Architecture

### Routing & Lazy Loading (`App.jsx`, `MainLayout.jsx`)

- `frontend/src/App.jsx` wraps the application in an app-level `<ErrorBoundary variant="app">` and `<BrowserRouter>`.
- All eight pages (`Dashboard`, `LiveMap`, `AIAssistant`, `DailyPlanner`, `IndoorAir`, `EcoImpact`, `Analytics`, `Settings`) are code-split via `lazyWithRetry()`, which catches transient module-load failures and performs a single bounded retry after `250 ms` before surfacing an error to the route boundary.
- `MainLayout.jsx` renders the skip link (`#main-content`), desktop `Sidebar`, top `Header`, route `<ErrorBoundary variant="route" key={location.pathname}>` wrapping `<Suspense fallback={<PageLoader />}>`, and mobile `MobileNav`, while updating `document.title` per route.
- `vite.config.js` configures manual vendor chunk splitting (`vendor-react`, `vendor-map`, `vendor-charts`) to keep initial bundle loads lean.

### `SettingsContext` (`context/SettingsContext.js`, `context/SettingsProvider.jsx`, `hooks/useSettings.js`)

- Centralizes user preferences (`profile`, `location`, `health`, `notifications`, `appearance`) loaded and normalized from `localStorage` (`airwise_settings_v1`).
- Subscribes to `prefers-color-scheme` and `prefers-reduced-motion` media queries and applies `data-theme` (`light` / `dark`) and `data-reduced-motion` attributes on `<html>` via `utils/theme.js` (paired with `public/theme-init.js` to avoid flash-of-wrong-theme on initial load while preserving strict `script-src 'self'` CSP).
- Exposes `changeSetting`, `replaceSettings`, `reloadSettings`, `resetPreferences`, `resolvedTheme`, `reducedMotion`, `storageError`, and `saved`.

### Centralized API Client & Hooks (`services/apiClient.js`, `services/assistantService.js`, `hooks/useEnvironmentData.js`)

- **`apiClient.js`:** Wraps `fetch` against `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`) and `/api/v1`. Enforces request timeouts via `AbortController` (`8000 ms` default, `16000 ms` for insights, `22000 ms` for chat), forwards caller abort signals, parses structured `{ error: { code, message, details } }` payloads, and throws typed `ApiError` instances (including `retryAfter` for HTTP `429`).
- **`assistantService.js`:** Minimizes chat payloads before sending to `/api/v1/assistant/chat`—trims history to the last 8 valid turns (`<= 1200` chars each), validates `conversation_id`, and includes `sensitivity`, `outdoor_activity`, and `sensitive_group` **only** when `airwise_ai_consent_v1` (`preferencesConsent`) is `true`. Profile names, emails, and unrelated `localStorage` keys are never transmitted.
- **`useEnvironmentData.js`:** Implements `useDashboardEnvironment`, `useForecastEnvironment`, `useOutdoorAqi`, `useAqiMapEnvironment`, `useSupportedLocations`, and `useDashboardInsight`. Uses monotonically incrementing sequence refs (`requestSeqRef`) and `AbortController` cleanup so rapid city switches never apply stale responses out of order.

### Error Boundaries (`components/ErrorBoundary.jsx`)

- Class-based React Error Boundary deployed at both application root (`variant="app"`) and route outlet (`variant="route"` keyed by `location.pathname`).
- Detects chunk-loading failures (`ChunkLoadError` / dynamic import errors), renders a localized accessible alert (`role="alert"`) without exposing stack traces, preserves `localStorage` user data, and offers manual **Try Again** and **Reload Page** actions without automatic reload loops.

### Client-Side Notification Engine (`utils/notificationEngine.js`, `utils/notificationStorage.js`, `components/header/NotificationCenter.jsx`)

- Pure evaluation engine (`evaluateEnvironmentalNotifications`) triggered inside the active UI when environmental data arrives.
- Evaluates four notification types:
  1. **AQI Alerts:** Triggers when `aqi > alertThreshold` (`100`, `200`, `300`, or `400`), with a `60`-minute cooldown (`AQI_COOLDOWN_MS`) and fingerprint deduplication.
  2. **Daily Summary:** Fires at most once per local calendar day per city (`daily:<city>`).
  3. **Weather Alerts:** Detects thunderstorm (`weather_code >= 95`), high heat (`>= 38°C`), cold (`<= 8°C`), high UV (`>= 7`), or strong wind (`>= 35 km/h`) with a `3`-hour cooldown (`WEATHER_COOLDOWN_MS`).
  4. **Eco Reminders:** Fires at most once per calendar day (`eco:lastDay`).
- **Suppression Policy:** Automatically suppresses AQI, summary, and weather notifications whenever backend metadata indicates `is_demo`, `is_stale`, `demonstration`, `stale`, `fallback`, or `unavailable`, preventing false alarms during degraded states.

### Browser `localStorage` & Backup Restoration (`utils/dataManagement.js`)

> **Important Architectural Boundary:** AirWise AI does **not** use a server-side or cloud database. All personal preferences, chats, planner items, eco logs, indoor checklists, and notification records are stored strictly in the user's browser `localStorage` on the local device.

- **Managed Keys:** `airwise_settings_v1`, `airwise_chat_history_v1`, `airwise_planner_v1`, `airwise_eco_progress_v1`, `airwise_indoor_checklist_v1`, `airwise_notifications_v1`, `airwise_notifications_meta_v1`, and `airwise_ai_consent_v1`.
- **Backup Export & Atomic Import:** `exportApplicationData` packages the 6 primary keys into a versioned JSON file (explicitly excluding `airwise_ai_consent_v1`). `importApplicationData` enforces a `2 MB` file cap, rejects `__proto__`/`constructor`/`prototype` keys and unsafe HTML/JS strings, validates every schema against normalizers, snapshots existing storage before writing, rolls back all writes on `QuotaExceededError` or write failure, and resets `airwise_ai_consent_v1` to `"false"` so users must explicitly re-opt in to AI preference sharing.

---

## 3. Backend Architecture

### FastAPI Application Structure (`app/main.py`, `app/core/`)

- `create_app(settings_override=None)` builds the FastAPI instance, configures secret-redacting logging (`configure_logging`), disables `/docs`, `/redoc`, and `/openapi.json` when `APP_ENV=production`, registers explicit `CORSMiddleware` (`GET`, `POST`, `OPTIONS`; no wildcards; `allow_credentials=False`), attaches `SecurityAndLimitMiddleware`, and mounts `api_router` at `/api/v1`.
- `SecurityAndLimitMiddleware` (`app/core/middleware.py`) is a pure ASGI middleware enforcing streaming request body size caps (`MAX_REQUEST_BODY_BYTES`, default `65536` bytes), attaching security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`, `X-Permitted-Cross-Domain-Policies`), adding `Cache-Control: no-store` on `/api/v1/assistant/chat` and `/api/v1/health`, and logging sanitized request summaries (`method path -> status (latency ms)`).
- `app/core/errors.py` registers global handlers returning uniform `{ "error": { "code", "message", "details" } }` JSON payloads without leaking stack traces.

### Environmental Services & Provider Integrations

- **`ResilientHttpClient` (`providers/http_client.py`):** Enforces HTTPS scheme and `ALLOWED_PROVIDER_HOSTS` (`air-quality-api.open-meteo.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`, `api.data.gov.in`), disables redirects (`follow_redirects=False`), caps response payloads at `2 MB`, applies request timeouts (`8.0s` default), and retries transient `5xx`/timeouts/network errors with exponential backoff (and bounded `Retry-After` handling on `429`).
- **Providers:**
  - `OpenMeteoGeocodingProvider`: Resolves coordinates, elevation, state, and timezone for the 8 supported Indian cities (falling back to verified catalog coordinates if offline).
  - `OpenMeteoAirQualityProvider`: Fetches current + hourly (`past_days=1`, `forecast_days=5`) concentrations and multi-point grid data (`center`, `±0.4°` N/S/E/W) deduplicated by snapped grid coordinates.
  - `OpenMeteoWeatherProvider`: Fetches current temperature, humidity, wind speed, UV index, and WMO weather code.
  - `CPCBDataGovProvider`: Optional ground-station client active only when `AQI_API_KEY` is configured; parses and averages station pollutants into India CPCB AQI.

### India CPCB-Style AQI Engine (`app/utils/aqi.py`)

- Implements official CPCB NAQI breakpoint interpolation for `PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, and `SO₂` with unit conversion (`µg/m³` / `mg/m³`), half-up rounding, trailing 24-hour/8-hour rolling averages (`min_required_hours` = 16/24 and 6/8), and strict AQI availability rules (`>= 3` valid pollutants including `PM2.5` or `PM10`).

### Caching, Deduplication & Rate Limiting (`services/cache.py`, `services/ai_conversation.py`)

- **`AsyncTTLCache`:** Bounded (`max_entries=256`) async-safe in-memory cache storing `expires_at` (fresh TTL) and `stale_until` (grace TTL). Used separately for geocoding (`24h` TTL), air quality (`10m` fresh / `60m` stale), CPCB (`10m` / `60m`), weather (`10m` / `60m`), map grids (`10m` / `60m`), and AI dashboard insights (`15m` fresh, `60s` for fallback responses).
- **`InFlightDeduplicator`:** Coalesces identical concurrent upstream/AI calls via shared `asyncio.Future` with `asyncio.shield` so parallel requests do not stampede Open-Meteo or Gemini quota.
- **`AIRateLimiter`:** Bounded (`max_clients=2048`) sliding-window rate limiter keyed by direct peer socket IP (`request.client.host`, ignoring unverified `X-Forwarded-For` headers). Defaults: `60/min` for valid environment queries, `15/min` for invalid locations, and `20/min` for AI endpoints.

```mermaid
sequenceDiagram
    autonumber
    participant UI as Frontend Hook
    participant API as FastAPI Endpoint
    participant Env as EnvironmentService
    participant Cache as AsyncTTLCache
    participant Dedup as InFlightDeduplicator
    participant CPCB as CPCB Provider (optional)
    participant OM as Open-Meteo CAMS
    participant AQI as CPCB AQI Calculator

    UI->>API: GET /api/v1/aqi/current?city=Kolkata
    API->>Env: get_current_aqi(city, client_key)
    Env->>Env: Rate limit + validate supported city
    alt AQI_API_KEY configured
        Env->>Cache: get_fresh(cpcb:kolkata)
        alt Cache miss
            Env->>Dedup: run(cpcb:kolkata)
            Dedup->>CPCB: HTTPS GET data.gov.in
            CPCB-->>Env: Station readings + CPCB AQI
        end
    end
    alt CPCB unconfigured or no valid stations
        Env->>Cache: get_fresh(aq:kolkata)
        alt Fresh cache hit
            Cache-->>Env: ParsedAirQualityData (cache_hit=true)
        else Cache miss
            Env->>Dedup: run(om-aq:kolkata)
            Dedup->>OM: HTTPS GET air-quality-api.open-meteo.com
            OM-->>Dedup: Hourly & current concentrations
            Dedup->>AQI: Rolling 24h/8h averages + CPCB breakpoints
            AQI-->>Dedup: CPCBCalculationResult
            Dedup->>Cache: set(aq:kolkata, TTL=600s, stale=3600s)
        end
    end
    Env-->>API: CurrentAQIResponse + EnvironmentMetadata
    API-->>UI: 200 OK JSON (provenance + freshness flags)
```

---

## 4. AI Conversation, Grounding & Fallback Flow

`AssistantService` enforces strict prompt isolation, context grounding, output validation, and deterministic fallback:

1. **Sanitization & Language Hint (`ai_safety.py`):** Strips control chars and forged XML boundary tags, flags prompt-injection patterns (`INJECTION_PATTERNS`), detects `en` / `bn` / `hi` intent, and enforces `preferences_consent` minimization.
2. **Multilingual City Resolution (`ai_city.py`):** Matches supported cities across English aliases and Bengali/Hindi inflected stems (`কলকাতা`, `दिल्ली`, etc.), returning explicit scope guidance for ambiguous or unsupported cities without calling Gemini.
3. **Context Construction (`ai_context.py`):** Concurrently fetches authoritative AQI, 24h forecast, and weather from `EnvironmentService`, computes the lowest-AQI 3-hour rolling window (`BestActivityWindow`) in city-local timezone, and serializes `<verified_environmental_context>`.
4. **Gemini Generation (`providers/gemini.py`):** Acquires a concurrency semaphore (`ai_max_concurrent_requests=5`), invokes `google-genai` `client.aio.models.generate_content` with `BLOCK_MEDIUM_AND_ABOVE` safety settings, structured JSON schema for `/assistant/insight`, and provider cooldown tracking on `401/403/404/429`.
5. **Output Validation (`ai_validation.py`):** Checks Gemini text against backend context—rejecting credential leaks, raw HTML, unsafe links, US EPA AQI categories (`Unhealthy`, `Hazardous`), AQI/category mismatches, fabricated station names, conflicting pollutant numbers/units/sub-indices, conflicting temperatures, wrong cities, unsupported morning/evening stereotypes, safety guarantees, medical prescriptions, or claims that HEPA filters remove `CO₂`.
6. **Verified Snapshot & Deterministic Fallback (`ai_fallback.py`):** When Gemini passes validation on environmental queries, prepends a deterministic Verified Environmental Data card so exact figures are always accurate; when Gemini is unconfigured, busy, fails, or fails validation, `build_fallback_chat_reply` / `build_fallback_insight` generates a grounded, multilingual (`en`/`bn`/`hi`) response via `airwise-rule-engine`.

```mermaid
flowchart TD
    Req["POST /api/v1/assistant/chat"] --> RL["AIRateLimiter (20 req/60s per IP)"]
    RL --> San["sanitize_user_input + minimize_preferences<br/>+ bound_conversation_history"]
    San --> City["resolve_requested_city (EN / BN / HI)"]
    City -->|"Unsupported / Ambiguous"| LimitReply["Deterministic City Limitation Reply"]
    City -->|"Pure Adversarial Injection"| Refusal["Deterministic Safe Refusal / Redirect"]
    City -->|"Resolved Supported City"| Ctx["EnvironmentalContextEngine.build_context<br/>(AQI + 24h Forecast + Weather + Best Window)"]
    Ctx --> Dedup["InFlightDeduplicator + Semaphore (max 5)"]
    Dedup -->|"GEMINI_API_KEY configured"| Gem["GeminiProvider.generate_content"]
    Dedup -->|"Unconfigured / Disabled / Cooldown"| FB["ai_fallback (airwise-rule-engine)"]
    Gem -->|"APIError / Timeout / Blocked"| FB
    Gem -->|"Raw Response"| Val["validate_chat_response<br/>(Secrets, HTML, CPCB scale, Pollutants, Dates, City, Claims)"]
    Val -->|"Invalid / Contradicts Context"| FB
    Val -->|"Valid"| Snap["Prepend Verified Snapshot (when applicable)<br/>mode: gemini-generative"]
    FB --> Resp["AssistantChatResponse + safety_notes + disclaimer"]
    Snap --> Resp
```

---

## 5. Backend Failure & Recovery Flow

AirWise AI is designed to degrade transparently rather than fail silently or fabricate live data:

```mermaid
flowchart TD
    Call["Upstream Provider Call<br/>(Open-Meteo / CPCB / Gemini)"] --> Outcome{"Outcome?"}
    Outcome -->|"200 Valid Payload"| Fresh["Cache Fresh (10m env / 15m insight)<br/>data_mode: estimated or live"]
    Outcome -->|"Timeout / 429 / 5xx / Bad JSON"| Retry["ResilientHttpClient Retry<br/>(Exponential backoff, max 2 env / 1 Gemini)"]
    Retry -->|"Retry Succeeds"| Fresh
    Retry -->|"Exhausted"| Stale{"Stale Cache Available?<br/>(<= 1 hr env)"}
    Stale -->|"Yes"| ServeStale["Serve Stale Cache<br/>is_stale=true, data_mode=stale<br/>Suppress AQI/Weather Notifications"]
    Stale -->|"No"| DemoCheck{"ENABLE_DEMO_FALLBACK?"}
    DemoCheck -->|"Yes (AQI/Forecast/Weather)"| Demo["Serve DEMO_CITIES Fallback<br/>is_demo=true, data_mode=demonstration"]
    DemoCheck -->|"No (or /aqi/map)"| Unavail["Return Honest Unavailable State<br/>aqi_available=false / points=[]"]

    subgraph Offline["Complete Backend Unreachable in Browser"]
        UIErr["EnvironmentStatusBanner (role='alert') + Retry Button<br/>Preserves localStorage settings, chats, planner, eco records"]
    end
```

---

## 6. Architectural Trade-offs & Single-Process Limitations

| Design Choice | Rationale | Trade-off / Limitation |
| :--- | :--- | :--- |
| **In-memory `AsyncTTLCache`, `AIRateLimiter`, and `InFlightDeduplicator`** | Zero external infrastructure required (no Redis/PostgreSQL setup for local dev or hackathon evaluation). | State is **single-process only**. Running multiple Uvicorn workers (`--workers N`) or horizontal containers isolates caches, cooldowns, and rate-limit buckets per process unless replaced by Redis or an API gateway. |
| **Browser `localStorage` for user data** | Maximizes privacy (no user account database or server-side PII retention) and keeps backend stateless. | Data does not sync across browsers/devices and is bounded by browser storage quotas (mitigated via JSON backup export/import). |
| **Static 8-city verified catalog** | Guarantees accurate coordinates, CPCB alignment, multilingual city resolution, and zero arbitrary geocoding injection. | Users outside the 8 supported Indian cities cannot query arbitrary towns or neighborhoods yet. |
| **Synchronous Gemini validation + deterministic fallback** | Eliminates hallucinated AQI numbers, wrong US EPA categories, and fabricated station names from reaching users. | Strict validation can occasionally reject an otherwise helpful Gemini answer if phrasing triggers a grounding check, seamlessly falling back to the deterministic engine instead. |
| **No server-side push infrastructure** | Avoids VAPID key management and background worker queues. | Environmental alerts are evaluated only while the application tab is open and fetching data. |
