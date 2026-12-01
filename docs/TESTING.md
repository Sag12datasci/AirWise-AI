# Testing & Quality Assurance Guide

This document explains AirWise AI's automated test suites, coverage methodology, accessibility scans, security regression checks, and reproducible execution commands for Windows and POSIX (macOS / Linux) environments.

> **Important:** Automated suites mock or disable external network providers (`ENABLE_LIVE_PROVIDERS=false`, mocked HTTPX/Gemini clients) so tests run deterministically offline without consuming external API quota. Live provider verification is handled separately via an optional manual smoke script.

---

## 1. Test Categories Overview

| Layer | Runner / Tool | Scope | External Providers |
| :--- | :--- | :--- | :--- |
| **Backend Unit, Integration & Security** | `pytest` + `pytest-cov` | 8 test modules covering CPCB AQI calculations, configuration & error handlers, caching/dedup/rate limits, API integration routes, AI safety/validation/fallback, and HTTP security middleware. | Mocked via `httpx.MockTransport` and fake Gemini clients. |
| **Frontend Unit, Security, Markdown & A11y** | Node built-in test runner (`node --test`) | 6 `.mjs` test files covering settings normalization, storage validation/backup rollback, CSV/Markdown/KaTeX safety, accessibility token & contrast rules, notification engine, planner/eco/analytics utilities. | Offline / pure JS modules. |
| **End-to-End Browser Journeys** | `playwright-core` + local Chromium/Edge | 8 full user journeys (A–H) across all 8 pages, plus responsive overflow checks (`320`, `375`, `390`, `768`, `1440` px) and offline backend error recovery. | Isolated browser contexts against local Vite preview + backend with `ENABLE_LIVE_PROVIDERS=false` and `GEMINI_API_KEY=""`. |
| **Automated Accessibility Scans** | `axe-core` injected into Playwright | Scans all 8 pages in both Light and Dark themes (1440px populated states), plus `NotificationCenter` and `Settings` confirm `alertdialog`. | Same isolated local environment. |
| **Static Linting & Audits** | `oxlint`, `npm audit`, `pip-audit`, `pip check` | Frontend static lint rules, dependency vulnerability audits, and Python dependency consistency. | Local / registry metadata. |
| **Optional Live-Provider Smoke Check** | `backend/scripts/smoke_live_providers.py` | Manual end-to-end check against real Open-Meteo endpoints for Kolkata. | **Live** HTTPS requests to Open-Meteo. |

---

## 2. Dependency Configuration & Browser Requirements

### Backend Development Dependencies

`backend/requirements.txt` contains runtime dependencies plus `pytest==9.2.0`. Coverage and vulnerability scanning tools (`pytest-cov==7.1.0`, `pip-audit==2.10.1`) are declared in `backend/requirements-dev.txt`:

**Windows (PowerShell):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

**macOS / Linux:**
```bash
cd backend
.venv/bin/python -m pip install -r requirements-dev.txt
```

### Frontend & Browser Requirements

- `frontend/package.json` declares `axe-core`, `oxlint`, `playwright-core`, and `vite`. Install cleanly via `npm ci` inside `frontend/`.
- **Chrome / Edge Requirement (`test:e2e`):** `playwright-core` uses an existing local Chromium-based browser rather than downloading browser binaries into the repository. `frontend/tests/e2e_browser_qa.mjs` checks standard Windows, macOS, and Linux paths for Google Chrome, Microsoft Edge, or Chromium. To specify a custom binary, set `CHROME_PATH` in your environment before running `npm run test:e2e`:
  - Windows PowerShell: `$env:CHROME_PATH="C:\Path\To\chrome.exe"`
  - macOS / Linux: `export CHROME_PATH="/path/to/google-chrome"`

---

## 3. Reproducible Test Commands

### Backend Tests & Coverage

**Windows (PowerShell):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest --cov=app --cov-report=term-missing -v
```

**macOS / Linux:**
```bash
cd backend
.venv/bin/python -m pytest --cov=app --cov-report=term-missing -v
```

**Backend Modules Covered (`backend/tests/`):**
- `test_aqi_calculator.py` — India CPCB breakpoints, unit conversions, half-up rounding, 24h/8h rolling windows, 3-pollutant & PM availability rules.
- `test_assistant.py` — Prompt-injection defense, English/Bengali/Hindi city resolution, consent minimization, Gemini response validation, deterministic fallback.
- `test_api_integration.py` — FastAPI route contracts, schemas, query validation, error envelopes.
- `test_config_and_errors.py` — `SecretStr`, CORS validation, production mode settings, global exception handlers.
- `test_environment.py` — `EnvironmentService` orchestration, CPCB vs. Open-Meteo precedence, map deduplication, demo fallback.
- `test_health.py` — `/api/v1/health` and `/api/v1/ready` integration reporting.
- `test_providers_and_cache.py` — `ResilientHttpClient`, host allowlist, retries, `AsyncTTLCache`, `InFlightDeduplicator`.
- `test_security_and_reliability.py` — `SecurityAndLimitMiddleware` body caps, security headers, rate limiting, secret redaction.

### Frontend Unit, Security & Accessibility Tests

Run inside `frontend/` (cross-platform):

```bash
cd frontend
npm test
```

**Frontend Utility & Service Coverage:**

```bash
cd frontend
node --experimental-test-coverage --test-coverage-include="src/utils/**" --test-coverage-include="src/services/**" --test tests/settings.test.mjs tests/security.test.mjs tests/accessibility.test.mjs tests/markdown.test.mjs tests/frontend_units.test.mjs tests/storage_validation.test.mjs
```

> **Coverage Scope Note:** Frontend coverage instruments JavaScript utilities (`src/utils/**`) and services (`src/services/**`) exercised by Node's built-in test runner. It does **not** instrument JSX React component files; UI components are verified separately through Playwright E2E journeys and `axe-core` browser scans.

### Frontend Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
```

### End-to-End Browser Journeys & `axe-core` Scans

Build the production bundle first, then run the isolated Playwright suite inside `frontend/`:

```bash
cd frontend
npm run build
npm run test:e2e
```

`e2e_browser_qa.mjs` checks whether ports `8000` and `4173` are available; if free, it uses `127.0.0.1:8000` and `127.0.0.1:4173`, and if either port is already occupied by an unrelated process, it automatically selects free ephemeral ports and builds an isolated temporary bundle without disturbing existing servers. It runs all journeys against isolated `browser.newContext()` instances with `ENABLE_LIVE_PROVIDERS=false` and `GEMINI_API_KEY=""`, then tears down its own servers cleanly.

**8 Tested Browser Journeys:**
- **Journey A (`A_dashboard`):** Dashboard load, city switching, and stale-response protection.
- **Journey B (`B_assistant`):** AI Assistant chat conversation, math rendering, local persistence, and conversation deletion.
- **Journey C (`C_planner`):** Smart Daily Planner forecast display, activity creation, editing, completion toggle, persistence, and deletion.
- **Journey D (`D_indoor`):** Indoor Air room switching, demo labelling, outdoor PM2.5 comparison, CADR calculator, and checklist.
- **Journey E (`E_eco_analytics`):** Eco Impact journey calculation/saving, Analytics summary sync, deletion, and eco challenges.
- **Journey F (`F_analytics`):** Analytics date range filtering (`24h`/`7d`/`30d`), accessible chart tables, CSV export download, and demo badges.
- **Journey G (`G_settings`):** Theme switching, temperature units, Reduce Motion, geolocation permission-denied handling, and JSON backup export/restore.
- **Journey H (`H_error_recovery`):** Stopping the backend mid-session, verifying preserved `localStorage` data and error banners, restarting backend, and recovering via Retry.

**Responsive Viewports Tested:** `320px`, `375px`, `390px`, `768px`, and `1440px` widths checking for zero horizontal overflow.

### Dependency & Security Audits

**Backend (`backend/`):**
```powershell
# Windows PowerShell
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pip_audit
```
```bash
# macOS / Linux
.venv/bin/python -m pip check
.venv/bin/python -m pip_audit
```

**Frontend (`frontend/`):**
```bash
cd frontend
npm audit
```

### Optional Live-Provider Smoke Test

Requires internet access to Open-Meteo APIs (run manually from `backend/`):

```powershell
# Windows PowerShell
.\.venv\Scripts\python.exe -m scripts.smoke_live_providers
```
```bash
# macOS / Linux
.venv/bin/python -m scripts.smoke_live_providers
```

---

## 4. Measured Test & Audit Results

Latest verified measurements recorded after final edits:

- **Backend `pytest`:** `154 passed` (`92%` statement coverage across `app/`).
- **Frontend `npm test`:** `36 passed` (`79.49%` line, `70.10%` branch, `80.00%` function coverage across `src/utils/**` and `src/services/**`).
- **Combined Unit/Integration Tests:** `190 passed`.
- **Browser E2E (`npm run test:e2e`):** `8 / 8` journeys passing (`A`–`H`, exit code `0`), `40 / 40` responsive viewport checks (`320px–1440px`) with zero horizontal overflow, `0` console errors, and `0` CSP violations.
- **Automated `axe-core` Accessibility:** `0` violations across all `20` scanned states (all 8 pages in Light and Dark themes, `NotificationCenter`, `Settings` confirm `alertdialog`, and populated `LiveMap` station/model-grid lists in Light and Dark themes).
- **Lint & Dependency Audits:** `0` Oxlint errors/warnings (`124` files); `0` known vulnerabilities in `npm audit` and `pip-audit`; `pip check` clean; `vite build` clean.
- **Targeted Browser Contrast Check:** Verified `.eco-hero-tag` dark-mode computed colors (`rgb(224, 245, 241)` on `rgb(36, 61, 68)`, contrast ratio **10.13:1**) in isolated Playwright verification.
