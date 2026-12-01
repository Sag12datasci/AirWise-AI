# AirWise AI — Backend API

FastAPI backend for **AirWise AI** (`Urban Air Quality Assistant`).

Provides India CPCB-aligned air quality estimates and forecasts via Open-Meteo Copernicus CAMS, optional official CPCB station data via `data.gov.in`, and Gemini generative AI assistance with deterministic rule-based fallbacks.

## Structure

- `app/main.py` — FastAPI app factory, explicit CORS, security middleware, OpenAPI setup
- `app/core/` — Pydantic Settings config, secret-redacting logging, streaming body-size & security header middleware, structured error handlers
- `app/api/v1/` — Versioned `/api/v1` router and endpoints
- `app/providers/` — Allowlisted HTTPS HTTPX client, Open-Meteo, CPCB, and Google Gen AI SDK wrappers
- `app/schemas/` — Request/response Pydantic models
- `app/services/` — Caching, rate limiting, in-flight deduplication, AI safety/validation, and environmental orchestration
- `app/utils/aqi.py` — India CPCB AQI calculation and breakpoint helpers
- `tests/` — Automated pytest suite

## Security & Rate-Limiting Notes

- **Secrets:** Keep `GEMINI_API_KEY` and `AQI_API_KEY` server-side in `backend/.env` (never commit `.env` or expose keys in `VITE_*` variables).
- **Single-Process Limitations:** `AsyncTTLCache`, `AIRateLimiter`, and `InFlightDeduplicator` use bounded in-memory asyncio structures (`max_entries=256`, `max_clients=2048`). In multi-worker or multi-instance deployments, limits and caches apply per worker process unless backed by a shared store or upstream gateway.
- **Client IP Resolution:** Rate limiting uses the direct peer socket host (`request.client.host`) and ignores unverified `X-Forwarded-For` headers so callers cannot spoof IPs to bypass limits.
- **Production Configuration:** Set `APP_ENV=production` (disables debug mode, `/docs`, `/redoc`, `/openapi.json`) and set explicit `PRODUCTION_CORS_ORIGINS` or `CORS_ORIGINS` (wildcards are rejected, and development localhost defaults are not permitted in production unless explicitly configured).
- **HTTP Headers:** Backend security headers protect API responses only; independently hosted frontend HTML documents must configure their own CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `X-Frame-Options` / `frame-ancestors` headers.

## Setup (Windows / Python 3.14)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

## Run Development Server

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive OpenAPI documentation is available at:
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

## Run Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
