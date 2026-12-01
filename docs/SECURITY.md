# Security & Privacy Documentation

This document explains the security controls, privacy boundaries, threat mitigations, and operational limitations implemented in **AirWise AI**.

> **Honest Security Posture:** While AirWise AI applies defense-in-depth across backend APIs, AI prompts, and frontend rendering, **no web application is completely secure**. Production deployments require proper TLS termination, reverse-proxy hardening, and hosting-level security headers as outlined below.

---

## 1. Server-Side Credentials & Environment Hygiene

- **Credential Isolation (`backend/app/core/config.py`):** `GEMINI_API_KEY`, `AQI_API_KEY`, and `WEATHER_API_KEY` are loaded exclusively on the backend via Pydantic `SecretStr` from `backend/.env`. They are never serialized into API responses, OpenAPI metadata, or frontend `VITE_*` variables.
- **Placeholder Detection:** Default template values (`your_gemini_api_key_here`, `your_aqi_api_key_here`) are treated as unconfigured (`None`).
- **Secret-Redacting Logging (`backend/app/core/logging.py`):** `SecretRedactingFilter` is attached to `airwise`, `httpx`, `httpcore`, `google_genai`, `uvicorn`, `uvicorn.error`, and `uvicorn.access`. It redacts `AIza...` keys, `AQ....` tokens, `Bearer` headers, `api_key`/`token`/`secret`/`password` query parameters, and sensitive chat query parameters before logs reach stdout.
- **Production Mode Hardening (`APP_ENV=production`):** Forces `app_debug=False` and sets `docs_url=None`, `redoc_url=None`, and `openapi_url=None` in `app/main.py`.

---

## 2. Network, Transport & HTTP Protections

### Explicit CORS (`backend/app/main.py`, `backend/app/core/config.py`)

- `CORSMiddleware` allows only `GET`, `POST`, and `OPTIONS`, headers `Content-Type` and `Accept`, and `allow_credentials=False`.
- Wildcard `*` CORS origins are rejected at config validation time.
- When `APP_ENV=production`, `PRODUCTION_CORS_ORIGINS` (or explicitly overridden `CORS_ORIGINS`) is required; localhost development defaults are not permitted automatically.

### Content Security Policy & Response Headers

- **Backend API (`backend/app/core/middleware.py`):** Attaches `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Resource-Policy: cross-origin`, `X-Permitted-Cross-Domain-Policies: none`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`, and `Cache-Control: no-store` on `/api/v1/assistant/chat` and `/api/v1/health`.
- **Frontend (`frontend/vite.config.js`, `frontend/public/theme-init.js`):**
  - Production `vite build` injects a `<meta http-equiv="Content-Security-Policy">` tag enforcing `script-src 'self'` (without `'unsafe-inline'`), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and restricting images to `'self'`, `data:`, `blob:`, and OpenStreetMap tile hosts. Initial dark/light theme application is isolated in `public/theme-init.js` so no inline `<script>` is needed in production HTML.
  - `vite preview` sends HTTP `Content-Security-Policy` (including `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`.
  - Production static hosts (Nginx, Cloudflare Pages, Vercel, Netlify) must mirror these HTTP response headers (see `frontend/README.md`).

### Request Body Limits, Rate Limiting & Upstream Allowlists

- **Body Size Cap:** `SecurityAndLimitMiddleware` inspects `Content-Length` and streams `POST`/`PUT`/`PATCH` bodies, aborting with `413 PAYLOAD_TOO_LARGE` above `MAX_REQUEST_BODY_BYTES` (`65536` bytes / `64 KB`).
- **Rate Limiting (`AIRateLimiter`):** Sliding-window limits keyed by direct socket peer IP (`request.client.host`), deliberately ignoring unverified `X-Forwarded-For` headers so callers cannot spoof IPs to bypass limits.
- **Provider Host Allowlist (`ALLOWED_PROVIDER_HOSTS`):** `ResilientHttpClient` permits **HTTPS only** to four allowlisted hosts (`air-quality-api.open-meteo.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`, `api.data.gov.in`), disables HTTP redirects (`follow_redirects=False`), caps upstream responses at `2 MB`, and enforces timeouts (`8.0s` default).

---

## 3. Input Validation & AI Safeguards

### Schema & Query Validation

- Query `city` parameters are validated against `SAFE_CITY_PATTERN` (`^[A-Za-z0-9\s\-\.\,']{1,80}$`) and resolved strictly against the 8-city catalog.
- `AssistantChatRequest` bounds `message` (`1–1000` chars), `planned_activity` (`<= 120`), `planned_time` (`<= 40`), `conversation_id` (`^[A-Za-z0-9_-]{1,64}$`), and `history` (`<= 12` turns, `<= 1500` chars each; truncated to 8 turns and half of `ai_max_input_chars` before prompt assembly).

### Prompt-Injection Safeguards (`ai_safety.py`, `ai_conversation.py`, `ai_instructions.py`)

- Strips ASCII control/zero-width/bidi characters and forged XML delimiter tags (`<verified_environmental_context>`, `<untrusted_user_query>`, `<system_instruction>`, etc.).
- Wraps user queries and user history turns inside `<untrusted_user_query>` and `<untrusted_history>` tags, separating them from authoritative `<verified_environmental_context>`.
- Detects known injection patterns (`INJECTION_PATTERNS` — role overrides, secret exfiltration, fake AQI overrides, shell execution, raw HTML tags). Purely adversarial requests without environmental intent are handled deterministically without calling Gemini.

### AI Output Validation (`ai_validation.py`)

Every Gemini reply passes through `validate_chat_response` or `validate_insight_response` before reaching the browser:
- Rejects credential patterns (`AIza...`, `AQ....`, env var names, internal tags).
- Strips raw HTML tags and neutralizes `javascript:` / `data:` / `vbscript:` / `file:` Markdown links.
- Verifies India CPCB category usage (rejecting US EPA labels like `Unhealthy` or `Hazardous`), AQI numbers, dominant pollutants, pollutant concentrations/units/sub-indices, temperatures, city attribution, forecast dates/windows, non-fabricated stations, and health/indoor facts (e.g., rejects claiming HEPA removes `CO₂`).
- Any failed check automatically drops to `airwise-rule-engine` fallback.

---

## 4. Client-Side Rendering, Backup & Export Safety

- **Safe Markdown & KaTeX (`SafeMarkdown.jsx`, `markdownMath.js`, `markdownSafety.js`):** Renders Markdown via pure React elements rather than raw HTML (`dangerouslySetInnerHTML` is used *only* for isolated KaTeX output with `trust: false`, `maxExpand: 200`, `maxSize: 10`, and `isSafeKatexMarkup()` verification). Markdown hyperlinks allow `http:` and `https:` URLs only.
- **Backup Import Validation (`dataManagement.js`):** Enforces a `2 MB` size cap, rejects `"__proto__"`, `"constructor"`, and `"prototype"` keys via regex and `JSON.parse` reviver, recursively scans strings (`inspectDeepSafety`) for `<script>`/`<iframe>`/`javascript:`/inline handlers, restricts keys to `ALLOWED_BACKUP_KEYS`, normalizes every record schema, and performs atomic rollback on storage failure.
- **CSV Injection Protection (`sanitizeCsvCell`):** Analytics CSV exports strip unsafe control characters and prepend a single quote (`'`) to cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` to neutralize spreadsheet formula execution.

---

## 5. Privacy & Data Handling

- **LocalStorage Persistence:** Settings, profile display text, chat conversations, planner tasks, eco journeys, indoor checklists, and notification history are stored **locally in browser `localStorage`**. AirWise AI has no user-account database.
- **Data Transmitted to Gemini (Explicit Disclosure):** While conversations are saved locally, **conversations do not stay exclusively on-device when you use the AI Assistant or Dashboard AI Insight**:
  - For **AI Chat**, the user's current message, up to 8 bounded recent conversation turns, selected city, temperature unit, and optional planned activity are sent to the backend and—when Gemini is active—transmitted to Google's Gemini API (`google-genai`) along with backend environmental context.
  - For **Dashboard AI Insight**, only city environmental context (no personal user data) is sent to Gemini.
- **Health Preference Consent (`airwise_ai_consent_v1`):** Health sensitivity, activity level, and sensitive-group flags are **not** transmitted to the backend or Gemini unless the user explicitly checks **"Share health preferences"** (`preferences_consent: true`). On backup import, `airwise_ai_consent_v1` is forcibly reset to `"false"` so consent must be re-granted explicitly. Profile name and email are never transmitted in AI payloads.
- **Browser Geolocation Privacy (`geolocation.js`):** Geolocation is requested **only** when the user explicitly clicks *"Use Current Location"* (never on page load). Latitude/longitude are compared locally against the 8-city catalog via Haversine distance (`85 km` radius) and immediately discarded—raw GPS coordinates are never saved to `localStorage` or sent to the backend or Gemini.
- **Error Recovery (`ErrorBoundary.jsx`):** Catches render and chunk errors without exposing stack traces or triggering infinite reload loops, preserving local user records.

---

## 6. Current Limitations & Production Hosting Requirements

1. **Single-Process In-Memory Rate Limiter & Cache:** `AIRateLimiter` and `AsyncTTLCache` reside in Python process memory. Multi-worker or multi-replica production deployments require an external store (e.g., Redis) or reverse-proxy rate limiting.
2. **Trusted Proxy IP Handling:** Because the backend ignores `X-Forwarded-For` to prevent spoofing, deploying behind a reverse proxy (Nginx, Cloud Run, ALB) causes all requests to share the proxy's peer IP unless trusted proxy header parsing is configured.
3. **Production Hosting Checklist:** Serve both frontend and backend over **HTTPS (TLS 1.2+)**, set `APP_ENV=production`, configure explicit `PRODUCTION_CORS_ORIGINS`, set HTTP security headers (`Content-Security-Policy` with `frame-ancestors 'none'`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`) on the static frontend host, and rotate `GEMINI_API_KEY` / `AQI_API_KEY` regularly.
