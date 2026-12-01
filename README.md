# AirWise AI — Urban Air Quality Assistant

**Atmospheric Intelligence · Breathe better, live better.**

![Python](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.165.0-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)
![Gemini](https://img.shields.io/badge/Google%20Gen%20AI-3.6.1-4285F4?logo=google&logoColor=white)
![AQI Standard](https://img.shields.io/badge/AQI%20Standard-India%20CPCB-0A7278)

AirWise AI is a full-stack urban air quality and environmental guidance platform built for individuals and families navigating urban air pollution across eight major Indian cities. It pairs India CPCB-aligned air quality estimates and weather forecasts from Open-Meteo (Copernicus CAMS) — plus optional official CPCB station integration — with safety-validated Google Gemini generative AI guidance, deterministic rule-based fallbacks, daily activity planning, indoor filtration tools, and transport carbon impact estimation.

---

## Visual Preview

| Desktop Dashboard (Light) | Desktop Dashboard (Dark) |
| :---: | :---: |
| ![AirWise AI Desktop Dashboard](docs/screenshots/dashboard-desktop.png) | ![AirWise AI Dark Mode Dashboard](docs/screenshots/dashboard-dark.png) |

| AI Assistant (Grounded Gemini) | Smart Daily Planner | Mobile Dashboard |
| :---: | :---: | :---: |
| ![AirWise AI Assistant](docs/screenshots/ai-assistant.png) | ![AirWise AI Smart Daily Planner](docs/screenshots/daily-planner.png) | ![AirWise AI Mobile Dashboard](docs/screenshots/dashboard-mobile.png) |

---

## Problem Statement & Motivation

Urban air pollution in India poses recurring health challenges for families, commuters, children, older adults, and people with respiratory or cardiovascular sensitivities. However, raw atmospheric concentrations (`µg/m³` or `mg/m³`) and fragmented weather reports are difficult to translate into everyday decisions:

- **Scale confusion:** Global apps often display US EPA AQI thresholds rather than the **India CPCB National Air Quality Index (NAQI)** scale (`0–500` across 6 categories: Good, Satisfactory, Moderate, Poor, Very Poor, Severe).
- **Actionability gap:** Knowing current pollution alone does not answer practical questions such as *"Which 3-hour window today has the lowest predicted AQI for a walk?"*, *"Does a HEPA purifier remove indoor CO₂?"*, or *"How much CO₂e does taking the metro save compared to a petrol car?"*
- **Trust & provenance ambiguity:** Many consumer tools blur the distinction between physical ground monitoring stations, atmospheric model estimates, and simulated demonstration values.

## Proposed Solution

AirWise AI delivers an accessible, privacy-conscious environmental assistant grounded in explicit data provenance:

1. **India CPCB-Aligned Environmental Pipeline:** Computes sub-indices and overall AQI (`0–500`) using official CPCB breakpoints and trailing 24-hour (`PM2.5`, `PM10`, `NO₂`, `SO₂`) / 8-hour (`CO`, `O₃`) averaging windows, clearly distinguishing Open-Meteo Copernicus CAMS model estimates from optional CPCB ground-station readings and demonstration fallbacks.
2. **Grounded Generative AI + Deterministic Fallback:** Constructs a bounded, XML-isolated environmental context from backend APIs before invoking Google Gemini (`google-genai`), validates every AI reply against backend readings and CPCB rules, and automatically falls back to a deterministic multilingual rule engine (`English`, `Bengali / বাংলা`, `Hindi / हिन्दी`) if Gemini is unconfigured, throttled, or fails validation.
3. **End-to-End Family & Lifestyle Toolkit:** Connects outdoor forecasts to daily scheduling, indoor ventilation vs. HEPA CADR sizing, and illustrative transport emission comparisons, with preferences and records stored locally in the browser.

---

## Core Features (All 8 Application Pages)

| Page | Route | Key Capabilities |
| :--- | :--- | :--- |
| **Air Quality Dashboard** | `/` | Current India CPCB AQI gauge (`0–500`), dominant pollutant, 6 pollutant sub-index cards, current weather metrics, health advisory, 24-hour hourly AQI chart, 5-day daily outlook, contextual **AI Insight** card, and lifestyle recommendations. |
| **Live AQI Map** | `/map` | Interactive Leaflet + OpenStreetMap map displaying either CPCB monitoring stations (when configured) or 5 deduplicated Open-Meteo CAMS model-grid points around the selected city, with search, category filter, station list, and detail panel. |
| **AI Assistant** | `/assistant` | Multi-turn conversational environmental assistant with automatic English/Bengali/Hindi city resolution, verified backend data summary cards, KaTeX math rendering, optional opt-in health preference sharing, and local chat history management. |
| **Smart Daily Planner** | `/planner` | Identifies the lowest-predicted-AQI 3-hour rolling window in city-local timezone, plots 24-hour forecast, lets users create/edit/complete/delete planned activities with predicted AQI badges, and summarizes daily exposure. |
| **Indoor Air Quality** | `/indoor` | Explores clearly labelled simulated room metrics (`Living Room`, `Bedroom`, `Kitchen`, `Study Room`), compares simulated indoor `PM2.5` against live/estimated outdoor `PM2.5`, includes an interactive **CADR Calculator** ($\text{CADR} = \text{Volume} \times \text{ACH}$), and tracks an indoor hygiene checklist. |
| **Eco Impact** | `/eco` | Calculates trip emissions (`kg CO₂e`) across 7 transport modes using illustrative factors, compares modes against a selectable baseline, logs completed journeys locally, tracks eco challenges, and highlights sustainable habits. |
| **Analytics** | `/analytics` | Analyzes a clearly labelled **synthetic demonstration dataset** (`24h`, `7d`, `30d`) with AQI distribution, hourly pattern charts, pollutant trend graphs, Eco Impact summary, and formula-injection-safe CSV export. |
| **Settings** | `/settings` | Configures profile display metadata, city selection (with explicit one-shot browser geolocation matching), health sensitivity preferences, alert thresholds (`100`/`200`/`300`/`400`), Light/Dark/System themes, `°C`/`°F` units, Reduce Motion, and JSON backup export/import/reset. |

**Supported Monitoring Cities (8):** Kolkata, Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, Pune, and Ahmedabad (with English aliases such as Calcutta, New Delhi, Bombay, Bangalore, Madras, Poona, plus Bengali and Hindi script stems in AI chat).

---

## Hackathon Challenge Alignment

- **Chosen Challenge:** **Urban Air Quality Assistant** (*Challenge 6 — subject to confirmation against the original hackathon challenge brief, which is not present in the repository*).
- **Alignment with Core Challenge Themes:**
  - **GenAI-powered guidance for families navigating urban pollution & smog:** Grounded Google Gemini chat and dashboard insights translate pollutant concentrations, forecasts, and weather into conservative precautions for children, older adults, and sensitive groups, with English, Bengali, and Hindi support.
  - **Lower-emission daily routines:** Smart Daily Planner surfaces lower-AQI forecast windows for outdoor routines, while Eco Impact quantifies illustrative transport `CO₂e` differences between petrol cars, motorcycles, electric cars, buses, metro, cycling, and walking.
  - **Indoor air quality guidance:** Combines simulated room comparison and an interactive HEPA CADR sizing calculator with live outdoor `PM2.5` comparison while explicitly clarifying that particle filtration does not remove `CO₂`.
  - **Understandable environmental impact:** Uses India CPCB categories, clear data provenance badges (`Estimated · Open-Meteo CAMS`, `Live · CPCB Station`, `Demo Fallback`, `Stale Cache`), and accessible data tables alongside charts.
- **Missing Challenge Materials (Requiring Confirmation):** Official challenge prompt wording, judging criteria weights, submission deadlines, required video duration, team roster/author details, and repository licensing terms were not included in the workspace and are intentionally not fabricated here.

---

## Technology Stack (Verified Versions)

### Backend
- **Python:** `3.14.6` (tested runtime)
- **Web Framework:** FastAPI `0.165.0`, Uvicorn `0.54.0`
- **Validation & Settings:** Pydantic `2.14.4`, Pydantic Settings `2.16.3`, python-dotenv `1.2.4`
- **HTTP & AI SDK:** HTTPX `0.29.0`, `google-genai` `3.6.1` (default model: `gemini-3.5-flash-lite`)
- **Testing & Audit:** `pytest` `9.2.0`, `pytest-cov` `7.1.0`, `pip-audit` `2.10.1` (declared in `backend/requirements-dev.txt`)

### Frontend
- **Node.js / npm:** Node `24.12.0` / npm `11.6.2`
- **UI & Routing:** React `^19.3.1`, React DOM `^19.3.1`, React Router DOM `^7.18.6`, Vite `^8.3.6`, `@vitejs/plugin-react` `^6.1.2`
- **Styling & Icons:** Tailwind CSS `^4.3.5` (`@tailwindcss/vite`), custom CSS variables (`theme.css`), Lucide React `^1.79.0`
- **Visualization, Maps & Math:** Recharts `^3.11.1`, Leaflet `^1.9.4`, React Leaflet `^5.0.0`, KaTeX `0.19.1`
- **Linting & Testing:** Oxlint `^1.90.0`, Node built-in test runner (`node --test`), Playwright Core `^1.65.1`, `axe-core` `^4.14.1`

---

## System Architecture

```mermaid
flowchart TB
    Browser["Browser SPA (React 19 + Vite)<br/>8 Lazy-Loaded Pages · SettingsContext · localStorage"]
    ApiClient["Centralized API Client<br/>AbortController · Timeouts · Structured Error Handling"]
    FastAPI["FastAPI Backend (/api/v1)<br/>SecurityAndLimitMiddleware · CORS · Exception Handlers"]
    EnvSvc["EnvironmentService<br/>AsyncTTLCache · InFlightDeduplicator · AIRateLimiter"]
    AiSvc["AssistantService<br/>Sanitizer · City Resolver · Context Engine · Validator · Fallback"]
    Providers["Allowlisted HTTPS Providers (HTTPX)"]
    OpenMeteo["Open-Meteo APIs<br/>Air Quality (CAMS) · Weather · Geocoding"]
    CPCB["Optional CPCB API<br/>data.gov.in (if AQI_API_KEY set)"]
    Gemini["Google Gemini API<br/>google-genai SDK (if GEMINI_API_KEY set)"]

    Browser <-->|"JSON over HTTP(S)"| ApiClient
    ApiClient <-->|"REST /api/v1/*"| FastAPI
    FastAPI --> EnvSvc
    FastAPI --> AiSvc
    AiSvc -->|"Authoritative Environmental Context"| EnvSvc
    EnvSvc --> Providers
    Providers --> OpenMeteo
    Providers --> CPCB
    AiSvc -->|"System Instruction + XML Context"| Gemini
```

### Environmental & AI Data Flow

1. **Environmental Requests:** Frontend hooks (`useEnvironmentData.js`) call `/api/v1/aqi/current`, `/api/v1/aqi/forecast`, `/api/v1/weather/current`, and `/api/v1/aqi/map` with `AbortController` race-condition protection. `EnvironmentService` checks fresh TTL caches (`AsyncTTLCache`), coalesces concurrent identical requests (`InFlightDeduplicator`), queries optional CPCB or Open-Meteo providers via `ResilientHttpClient`, computes India CPCB AQI (`app/utils/aqi.py`), and falls back cleanly to stale cache or demonstration samples when upstream providers fail.
2. **AI Requests:** `assistantService.js` sends only the current message, bounded recent chat turns, city, temperature unit, and—only if explicitly opted in—minimized health preferences. `AssistantService` sanitizes inputs, resolves English/Bengali/Hindi city names, builds verified context from `EnvironmentService`, calls Gemini (`google-genai`), runs `validate_chat_response` / `validate_insight_response`, and drops to `airwise-rule-engine` if Gemini is unavailable, throttled, or fails grounding checks.

---

## Project Directory Structure

```text
Urban Air Quality Assistant/
├── README.md
├── .gitignore
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── DATA_METHODOLOGY.md
│   ├── DEMO.md
│   ├── SECURITY.md
│   ├── TESTING.md
│   ├── USER_GUIDE.md
│   └── screenshots/
├── backend/
│   ├── .env.example
│   ├── README.md
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── api/v1/
│   │   │   ├── router.py
│   │   │   └── endpoints/ (health.py, environment.py, assistant.py)
│   │   ├── core/ (config.py, errors.py, logging.py, middleware.py)
│   │   ├── providers/ (cpcb.py, gemini.py, http_client.py, open_meteo.py)
│   │   ├── schemas/ (assistant.py, common.py, environment.py, health.py)
│   │   ├── services/ (ai_*.py, assistant_service.py, cache.py, demo_data.py, environment_service.py)
│   │   └── utils/ (aqi.py)
│   ├── scripts/smoke_live_providers.py
│   └── tests/ (8 pytest modules)
└── frontend/
    ├── .env.example
    ├── .oxlintrc.json
    ├── README.md
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── vite.config.js
    ├── public/ (favicon.svg, theme-init.js)
    ├── src/
    │   ├── App.jsx, main.jsx, index.css
    │   ├── components/ (analytics, assistant, common, dashboard, eco, header, indoor, map, planner, settings)
    │   ├── context/ (SettingsContext.js, SettingsProvider.jsx)
    │   ├── data/ (analyticsData.js, assistantData.js, dashboardData.js, ecoData.js, indoorData.js, mapData.js, plannerData.js, searchData.js, settingsData.js)
    │   ├── hooks/ (useEnvironmentData.js, useSettings.js)
    │   ├── layouts/MainLayout.jsx
    │   ├── pages/ (Dashboard.jsx, LiveMap.jsx, AIAssistant.jsx, DailyPlanner.jsx, IndoorAir.jsx, EcoImpact.jsx, Analytics.jsx, Settings.jsx)
    │   ├── services/ (apiClient.js, assistantService.js)
    │   ├── styles/ (17 CSS modules including theme.css)
    │   └── utils/ (analyticsUtils.js, aqi.js, chatStorage.js, dataManagement.js, ecoStorage.js, ecoUtils.js, geolocation.js, healthGuidance.js, indoorStorage.js, indoorUtils.js, markdownMath.js, markdownSafety.js, navigation.js, notificationEngine.js, notificationStorage.js, plannerStorage.js, plannerUtils.js, settingsStorage.js, temperature.js, theme.js)
    └── tests/ (7 .mjs test suites including E2E & axe-core)
```

---

## Installation & Quick Start

### Prerequisites

- **Python:** 3.12+ recommended (verified on Python `3.14.6`)
- **Node.js:** 22+ / 24+ (verified on Node `24.12.0`, npm `11.6.2`)
- **Browser (optional, for E2E & accessibility tests):** Google Chrome or Microsoft Edge

### 1. Backend Setup

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# Optional for coverage & dependency audits:
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# Optional for coverage & dependency audits:
pip install -r requirements-dev.txt
cp .env.example .env
```

### 2. Frontend Setup

```bash
cd frontend
npm ci
# Optional local API override:
# cp .env.example .env.local   (or Copy-Item .env.example .env.local in PowerShell)
```

### 3. Environment Configuration

Edit `backend/.env` (never commit real `.env` files):

| Variable | Required? | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional | Unset | Server-side Google Gemini API key. If unset or placeholder, AirWise AI runs seamlessly using its deterministic rule-based fallback (`airwise-rule-engine`). |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` | Target Gemini model identifier. |
| `AQI_API_KEY` | Optional | Unset | Server-side `data.gov.in` API key for CPCB monitoring station readings. If unset, AirWise AI uses Open-Meteo Copernicus CAMS model estimates (no key required). |
| `ENABLE_LIVE_PROVIDERS` | Optional | `true` | Enables live HTTPS calls to Open-Meteo (and CPCB if keyed). |
| `ENABLE_DEMO_FALLBACK` | Optional | `true` | Enables clearly labelled demonstration samples if live providers fail. |
| `APP_ENV` | Optional | `development` | `development`, `test`, or `production` (disables `/docs`, `/redoc`, `/openapi.json` in `production`). |
| `CORS_ORIGINS` | Optional | Local Vite ports (`5173`, `4173`) | Explicit comma-separated allowed origins (wildcards rejected). |
| `PRODUCTION_CORS_ORIGINS` | Prod only | Unset | Explicit origins used when `APP_ENV=production`. |

Frontend (`frontend/.env.local`, optional):
- `VITE_API_BASE_URL=http://127.0.0.1:8000`
- `VITE_API_TIMEOUT_MS=8000`

> **Never place `GEMINI_API_KEY` or `AQI_API_KEY` in any `VITE_*` variable.**

### 4. Start Development Servers

**Terminal 1 — Backend (`http://127.0.0.1:8000`):**
```powershell
# Windows PowerShell (from backend/)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
```bash
# macOS / Linux (from backend/)
.venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
Interactive OpenAPI docs in development: `http://127.0.0.1:8000/docs` and `http://127.0.0.1:8000/redoc`.

**Terminal 2 — Frontend (`http://127.0.0.1:5173`):**
```bash
cd frontend
npm run dev
```

### 5. Production Build & Preview

```bash
cd frontend
npm run build
npm run preview
```
`npm run build` outputs static assets into `frontend/dist/` and injects a production `<meta http-equiv="Content-Security-Policy">` tag. `npm run preview` serves `dist/` at `http://127.0.0.1:4173` with production HTTP security headers.

---

## Testing & Verification

Full commands, coverage breakdowns, and environment details are documented in [docs/TESTING.md](docs/TESTING.md).

```powershell
# Backend unit + API integration + security tests with coverage (from backend/)
.\.venv\Scripts\python.exe -m pytest --cov=app --cov-report=term-missing -v

# Frontend unit, security, accessibility, and markdown tests (from frontend/)
npm test

# Frontend lint & production build (from frontend/)
npm run lint
npm run build

# End-to-end Playwright browser journeys (requires Chrome or Edge)
npm run test:e2e
```

**Latest Verified Results:**
- **154** passing backend `pytest` tests (**92%** statement coverage across `app/`).
- **36** passing frontend `node --test` tests (**190** combined unit/integration tests; **79.49%** line, **70.10%** branch, **80.00%** function coverage across instrumented `src/utils/**` and `src/services/**`).
- **8 / 8** passing Playwright end-to-end browser journeys (`A`–`H`) with `0` console errors, `0` CSP violations, and `0` horizontal overflow across **40** responsive viewport checks (`320px–1440px`).
- **0** `axe-core` accessibility violations across **20** scanned states (all 8 pages in Light and Dark themes, interactive dialogs, and populated `LiveMap` station/model-grid lists).
- **0** Oxlint errors or warnings; **0** known vulnerabilities in `npm audit` and `pip-audit`; `pip check` and `vite build` clean.

---

## Security, Privacy & Accessibility

- **Security & Privacy ([docs/SECURITY.md](docs/SECURITY.md)):** Server-side `SecretStr` credentials, secret-redacting log filters (`SecretRedactingFilter`), allowlisted HTTPS upstream hosts (`ALLOWED_PROVIDER_HOSTS`), strict CORS without wildcards or cookies, streaming request body caps (`64 KB`), sliding-window per-IP rate limiting, XML delimiter isolation for untrusted prompts, response grounding validation, safe Markdown/KaTeX rendering, prototype-pollution-safe backup import, and CSV formula sanitization. User settings, planner items, eco logs, and chat histories live in browser `localStorage`; when AI generation is requested, the prompt, bounded recent turns, and explicitly consented health preferences are sent to Google Gemini via the backend.
- **Accessibility:** Skip-to-main-content link, keyboard-accessible dialogs and navigation (`Escape` handling and focus restoration), `aria-live` status regions, non-color AQI category labels and icons, `AccessibleChartTable` data tables paired with charts, Light/Dark/System themes, and `Reduce Motion` enforcement (`prefers-reduced-motion` + explicit toggle).

---

## Environmental Methodology Overview

- **Outdoor Air Quality:** Modelled pollutant concentrations (`PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `SO₂`) from Open-Meteo Air Quality API (Copernicus CAMS ~40 km grid) or optional CPCB monitoring station averages (`data.gov.in`) are converted to CPCB units and interpolated against official **India CPCB NAQI** breakpoints using trailing 24-hour/8-hour averages and minimum data capture rules (`>= 3` pollutants including `PM2.5` or `PM10`).
- **Indoor Air & Analytics:** Indoor room figures and 30-day Analytics series are **clearly labelled synthetic demonstration datasets**; they do not come from physical home sensors or historical regulatory archives.
- **Eco Impact:** Uses illustrative transport emission factors (`0.0` to `0.18 kg CO₂e/passenger-km`) for direct operational comparisons, not full vehicle lifecycle assessments.

See [docs/DATA_METHODOLOGY.md](docs/DATA_METHODOLOGY.md) for complete formulas, tables, and caveats.

---

## Known Limitations & Future Scope

1. **Model Estimates vs. Ground Stations:** Without a configured `AQI_API_KEY`, outdoor readings and map grid cells are Copernicus CAMS model estimates (~40 km resolution) rather than physical CPCB CAAQMS street-level observations.
2. **Eight Supported Cities:** Coverage is currently limited to 8 Indian cities; unsupported cities return clear 404/guidance responses rather than unverified coordinates.
3. **Single-Process In-Memory State:** `AsyncTTLCache`, `AIRateLimiter`, and `InFlightDeduplicator` run in-process; multi-worker production deployments would need Redis or an upstream API gateway for shared state.
4. **Simulated Modules & Local Persistence:** Indoor Air readings, Historical Analytics, and Eco Impact logs are client-side/simulated (backed by browser `localStorage`, not a cloud database or IoT sensor bridge).
5. **No Background Web Push Notifications:** Notifications are evaluated inside the active browser tab when environmental data loads (`notificationEngine.js`), not via background Service Worker push.

**Future Scope:** Multi-station CPCB spatial interpolation, real IoT indoor monitor ingestion (MQTT/Matter), historical database storage for Analytics, Redis-backed rate limiting/caching, and additional Indian Tier-2/Tier-3 cities.

---

## Documentation Index

- [Architecture & System Design](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Environmental Data & Calculation Methodology](docs/DATA_METHODOLOGY.md)
- [Testing & Quality Assurance](docs/TESTING.md)
- [Security & Privacy Architecture](docs/SECURITY.md)
- [User Guide](docs/USER_GUIDE.md)
- [Hackathon Demonstration Walkthrough](docs/DEMO.md)

---

## Data-Source Attributions

- **Air Quality & Weather Model Data:** [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) utilizing **Copernicus Atmosphere Monitoring Service (CAMS)** data and national weather models.
- **Geocoding Reference Metadata:** [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) (GeoNames / CC BY 4.0).
- **Optional Ground Station Data:** Central Pollution Control Board (CPCB) India via [data.gov.in](https://data.gov.in/) (active only when `AQI_API_KEY` is configured).
- **Map Tiles:** [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (`© OpenStreetMap contributors`) rendered via Leaflet.

---

## Author & Licensing

- **GitHub Maintainer:** [@Sag12datasci](https://github.com/Sag12datasci) — Repository: [Sag12datasci/AirWise-AI](https://github.com/Sag12datasci/AirWise-AI)
- **License:** Unspecified (no open-source license file has been added; all rights reserved by default unless a license is explicitly added by the owner).
