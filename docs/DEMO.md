# Hackathon Demonstration Walkthrough (3–5 Minutes)

This is a suggested live walkthrough and presentation script for demonstrating **AirWise AI — Urban Air Quality Assistant** (*Atmospheric Intelligence*).

> **Verification Note:** No demonstration video has been pre-recorded in this repository. Official video duration or submission format rules should be confirmed against the original hackathon challenge materials before final submission.

---

## Recommended Setup Before Presenting

1. Start the FastAPI backend (`uvicorn app.main:app --host 127.0.0.1 --port 8000`) with `ENABLE_LIVE_PROVIDERS=true` and a valid `GEMINI_API_KEY` in `backend/.env` (if offline or without a key, the app seamlessly demonstrates its deterministic fallback).
2. Start the React frontend (`npm run dev` on `http://127.0.0.1:5173` or `npm run preview` on `http://127.0.0.1:4173`).
3. Open the app in a clean browser window at `1280×800`+ desktop width, starting on the **Dashboard** (`/`).

---

## 10-Step Demonstration Sequence (~4 Minutes)

| Step | Time | Screen / Action | What to Highlight |
| :--- | :--- | :--- | :--- |
| **1. Problem Intro** | `0:00–0:25` | Dashboard (`/`) | Explain the urban air pollution challenge: families need actionable, India CPCB-compliant guidance rather than raw pollutant numbers or US EPA AQI mismatches. |
| **2. Environmental Dashboard** | `0:25–0:55` | Dashboard (`/`) | Point out the India CPCB `0–500` gauge, explicit `Estimated · Open-Meteo CAMS` provenance badge, 6 pollutant sub-indices, 24h/5-day forecasts, and **AI Insight** card. |
| **3. City Switching** | `0:55–1:15` | Top bar Location Selector | Switch from **Kolkata** to **Delhi** (or **Bengaluru**). Highlight race-condition-safe loading and how AQI, dominant pollutant, weather, and AI Insight update together. |
| **4. Forecast-Based AI Guidance** | `1:15–1:50` | AI Assistant (`/assistant`) | Ask: *"When is the lowest predicted AQI window today for an outdoor walk, and what precautions should sensitive family members take?"* Show the Gemini badge, verified data summary, dated forecast window, and disclaimer. |
| **5. Multilingual City Resolution** | `1:50–2:15` | AI Assistant (`/assistant`) | Ask a quick Bengali or Hindi query such as *"দিল্লির আজকের বাতাসের মান কেমন?"* or *"दिल्ली में आज हवा की गुणवत्ता कैसी है?"* Show automatic city detection and localized grounded response. |
| **6. Smart Daily Planner** | `2:15–2:40` | Daily Planner (`/planner`) | Show the **Best Activity Window** card, hourly forecast curve, and create a quick activity (e.g., *Evening Walk* at `18:00`) to display its predicted AQI badge. |
| **7. Indoor Air & CADR** | `2:40–3:10` | Indoor Air (`/indoor`) | Switch to **Kitchen** vs **Living Room** (explicitly noting the `Demo` badge), show live outdoor `PM2.5` comparison, and adjust **CADR Calculator** dimensions (noting HEPA removes particles, not `CO₂`). |
| **8. Eco Impact Calculator** | `3:10–3:35` | Eco Impact (`/eco`) | Compare **Metro** vs **Petrol Car** for a `15 km` commute, highlight illustrative `kg CO₂e` savings, and mention Analytics (`/analytics`) CSV export. |
| **9. Accessibility & Personalization** | `3:35–4:00` | Settings (`/settings`) | Toggle **Dark Mode**, switch `°C`/`°F`, point out **Reduce Motion**, opt-in health preference consent, and JSON backup export/import. |
| **10. Security, Testing & Limitations** | `4:00–4:30` | Closing Summary | Summarize key engineering rigor: server-side secrets, prompt-injection isolation + output validation + deterministic fallback, `190` automated unit/integration tests, `8` E2E browser journeys, automated `axe-core` accessibility testing, and honest disclosure of model estimates vs. CPCB stations and simulated demo modules. |

---

## Concise Presentation Script

> **0:00 — Problem & Dashboard:**  
> "Urban air pollution affects millions of families daily, yet raw pollutant measurements rarely answer practical questions like *when* to go outside or *how* to ventilate indoors. This is **AirWise AI — Atmospheric Intelligence**. On the Dashboard, we calculate **India CPCB AQI (`0–500`)** across six pollutants from Open-Meteo Copernicus CAMS forecasts—or official CPCB stations when keyed—and clearly label data provenance so users always know whether readings are model estimates, station measurements, or demo samples."
>
> **0:55 — City Switching & Grounded Gemini Assistant:**  
> "Switching cities—say from Kolkata to Delhi—cancels stale requests cleanly and refreshes current pollutants, 5-day forecasts, and our contextual AI Insight. In the **AI Assistant**, every user question is isolated from backend environmental data, checked for prompt injection, and sent to Google Gemini (`google-genai`). Notice how Gemini recommends the exact lowest-predicted-AQI window from our backend forecast without inventing station names—and it works across **English, Bengali, and Hindi** with automatic deterministic fallback if Gemini is ever unavailable."
>
> **2:15 — Smart Daily Planner, Indoor Air & Eco Impact:**  
> "That same forecast powers the **Smart Daily Planner**, highlighting the lowest-predicted 3-hour window and scoring planned routines. On **Indoor Air**, clearly labelled simulated room metrics pair with live outdoor `PM2.5` comparisons and a **CADR Calculator** (`Volume × ACH`) while clarifying that HEPA filters particles, not `CO₂`. On **Eco Impact**, commuters can compare illustrative `CO₂e` emissions across walking, cycling, metro, bus, electric car, motorcycle, and petrol car."
>
> **3:35 — Accessibility, Privacy & Engineering Rigor:**  
> "In **Settings**, users control Dark/Light/System themes, `°C`/`°F`, Reduce Motion, opt-in AI health preference consent, and validated JSON backups—stored locally in browser `localStorage` with zero server-side PII database. Under the hood, AirWise AI is verified by **190 unit and integration tests**, **8 Playwright browser journeys**, automated **`axe-core` accessibility audits**, and **zero known dependency vulnerabilities**. Thank you."
