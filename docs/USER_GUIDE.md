# AirWise AI — User Guide

Welcome to **AirWise AI** (`Atmospheric Intelligence`). This guide walks through every page and feature of the application.

---

## 1. Selecting a City & Global Header Controls

- **Preferred Location Selector (Top Bar):** Click your active city (e.g., *Kolkata, India*) in the header to switch between the **8 supported Indian cities**: Kolkata, Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, Pune, and Ahmedabad.
- **Detecting Location:** Click **"Use Current Location"** in the Location selector or **Settings → Location**. Your browser will ask for permission once; AirWise AI matches your coordinates locally to the nearest supported city within `85 km` and discards the raw coordinates immediately. If you are outside the 8-city coverage radius or deny permission, your previously saved city is preserved.
- **Global Search (Magnifying Glass Icon):** Quickly search across cities, pages, pollutants, and settings sections.
- **Notification Center (Bell Icon):** Opens triggered in-tab AQI alerts, daily air summaries, weather advisories, and eco reminders. Unread counts clear when reviewed or marked read.

---

## 2. Air Quality Dashboard (`/`)

- **Reading the AQI Gauge & Categories:** AirWise AI follows the **India CPCB National Air Quality Index (`0–500`)**:
  - `0–50` **Good** (Green) — Minimal impact.
  - `51–100` **Satisfactory** (Light Green) — Minor discomfort for sensitive individuals.
  - `101–200` **Moderate** (Yellow) — Breathing discomfort for people with asthma, lung, or heart conditions.
  - `201–300` **Poor** (Orange) — Breathing discomfort on prolonged exposure.
  - `301–400` **Very Poor** (Red) — Respiratory illness risk on prolonged exposure.
  - `401–500` **Severe** (Maroon) — Serious health impact; avoid outdoor exertion.
- **Understanding Data Provenance Badges:**
  - `Estimated · Open-Meteo CAMS`: Computed from Copernicus CAMS atmospheric model data using India CPCB breakpoints (not a physical ground station).
  - `Live · CPCB Station`: Official monitoring station average (shown only when `AQI_API_KEY` is configured on the server).
  - `Stale Cache`: Temporarily serving cached readings because an upstream refresh failed.
  - `Demo Fallback`: Simulated sample readings active when live providers are unavailable or disabled.
- **Pollutants, Forecasts & AI Insight:** Inspect the 6 CPCB pollutants (`PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `SO₂`), 24-hour hourly trend, 5-day daily outlook, and the **AI Insight** card (click the refresh button to request a fresh summary). Chart cards also include an accessible data table view.

---

## 3. Live AQI Map (`/map`)

- View the interactive Leaflet map centered on your selected city.
- Depending on backend configuration, markers represent either **CPCB monitoring stations** (`measured_station`) or **Open-Meteo CAMS ~40 km model grid points** (`model_grid`).
- Use the search box and category dropdown (`All`, `Good`, `Satisfactory`, `Moderate`, `Poor`, `Very Poor`, `Severe`) to filter points, or select any item from the station list to inspect its AQI, `PM2.5`, `PM10`, dominant pollutant, and source provenance.

---

## 4. AI Assistant (`/assistant`)

- **Asking Questions:** Type your question (or click a suggested prompt) about current AQI, lowest-AQI outdoor windows, indoor filtration, or transport emissions. You can also write in **English, Bengali (বাংলা), or Hindi (हिन्दी)** and mention any supported city by name.
- **Verified Data Cards & Math:** Responses include a grounded environmental summary card, source freshness metadata, and cleanly formatted mathematical formulas (such as CADR or CO₂e equations).
- **Sharing Optional Health Preferences:** By default, health sensitivity preferences remain on your device. Check **"Share health preferences"** in the context bar above the chat only if you want your sensitivity, outdoor activity level, and sensitive-group flag included in AI guidance requests.
- **Managing History:** Open the history sidebar (`History` icon / `+ New Chat`) to switch between or delete saved conversations stored locally in your browser.

---

## 5. Smart Daily Planner (`/planner`)

- **Best Activity Window:** Displays the consecutive 3-hour window in the next 24 hours with the lowest predicted AQI in your city's local timezone (with a clear note that lower predicted AQI does not guarantee zero health risk).
- **Creating & Managing Activities:** Click **Add Activity**, enter a title, activity type, and time (`HH:MM`), and save. Each timeline item matches against the hourly forecast for that hour and shows its predicted AQI badge. You can edit, check off as completed, or delete activities at any time.

---

## 6. Indoor Air Quality (`/indoor`)

- **Simulated Room Readings:** Switch between `Living Room`, `Bedroom`, `Kitchen`, and `Study Room` to explore clearly badged **Demo** indoor metrics (`PM2.5`, `PM10`, `CO₂`, `TVOC`, temperature, humidity). These are educational simulation values, not live home sensor feeds.
- **Smart Ventilation Comparison:** Compares the selected room's simulated `PM2.5` against the backend's current outdoor `PM2.5` for your city to suggest whether filtered containment or periodic ventilation is preferable.
- **CADR Calculator:** Enter room **Length**, **Width**, and **Height** (in metres) and choose a target **ACH** (`3`–`6` Air Changes per Hour) to calculate the recommended purifier Clean Air Delivery Rate ($\text{CADR} = L \times W \times H \times \text{ACH}$ in $\text{m}^3/\text{h}$). Remember: HEPA purifiers capture particles, not `CO₂`.
- **Checklist:** Track everyday indoor air hygiene habits (kitchen exhaust, damp dusting, avoiding indoor smoke).

---

## 7. Eco Impact (`/eco`)

- **Carbon Calculator:** Enter trip distance (`km`), select a transport mode (`Walking`, `Cycling`, `Metro`, `Public Bus`, `Electric Car`, `Motorcycle`, `Petrol Car`), and choose a baseline mode (default `Petrol Car`). View estimated trip emissions (`kg CO₂e`), avoided emissions, and percentage reduction based on illustrative operational factors.
- **Saving & Managing Journeys:** Click **Save Completed Journey** and confirm to log the trip locally in **Impact History**, or delete individual trips / clear history.
- **Eco Challenges & Alternatives:** Toggle daily sustainable challenges to track points locally and browse practical habit swaps.

---

## 8. Analytics (`/analytics`)

- **Synthetic Demonstration Dataset:** Explores 30 days (`720` hourly records) of clearly labelled **Demo** air quality patterns. These are synthetic demonstration curves, not real historical regulatory observations.
- **Filtering & Charts:** Switch between `24 Hours`, `7 Days`, and `30 Days` to inspect AQI statistics, min/max daily ranges, AQI category distribution, hourly diurnal patterns, and per-pollutant trends.
- **Exporting CSV:** Click **Export CSV** to download the filtered dataset with UTC timestamps, pollutant columns, India CPCB category labels, and `"Synthetic Demo Data"` source tags (protected against spreadsheet formula injection).

---

## 9. Settings (`/settings`)

- **Profile & Location:** Set an optional display name/email (stored locally only, never sent to AI) and preferred city or geolocation detection.
- **Health & Notifications:** Configure pollution sensitivity, outdoor activity level, sensitive-group flag, and toggle AQI alerts (threshold `100` / `200` / `300` / `400`), daily summary, weather alerts, and eco reminders.
- **Appearance:**
  - **Theme:** Choose **Light**, **Dark**, or **System Default**.
  - **Temperature Unit:** Switch between **Celsius (`°C`)** and **Fahrenheit (`°F`)** across weather cards, notifications, and AI replies.
  - **Reduce Motion:** Enable to minimize CSS animations and transitions immediately.
- **Data & Privacy:** Inspect local storage usage, **Export Backup (JSON)**, **Import Backup (JSON)** (validates schemas and resets AI health-preference consent to off for safety), or **Reset / Clear Data**.

---

## Troubleshooting

| Symptom | Likely Cause | What to Do |
| :--- | :--- | :--- |
| **"Unable to reach the AirWise AI backend service"** banner | Backend server is stopped or `VITE_API_BASE_URL` points to the wrong port. | Ensure Uvicorn is running on `http://127.0.0.1:8000` (check `http://127.0.0.1:8000/api/v1/health`) and click **Retry**. |
| **AI Assistant shows `Fallback · airwise-rule-engine`** | `GEMINI_API_KEY` is not set in `backend/.env`, quota/rate limit was reached, or a temporary Gemini error occurred. | Normal operation continues via the grounded deterministic rule engine. To enable Gemini, set a valid `GEMINI_API_KEY` in `backend/.env` and restart the backend. |
| **Dashboard shows `Demo Fallback` or `Stale Cache`** | `ENABLE_LIVE_PROVIDERS=false` or Open-Meteo is temporarily unreachable/offline. | Check internet connectivity and `ENABLE_LIVE_PROVIDERS=true` in `backend/.env`, then click **Retry**. |
| **Geolocation says unsupported or permission denied** | Browser blocked location access or your device is >85 km from the 8 supported Indian cities. | Select any supported city manually from the header dropdown or Settings. |
