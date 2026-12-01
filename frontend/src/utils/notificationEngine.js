import { formatTemperature } from "./temperature.js";

export const NOTIFICATION_ENGINE_META_KEY = "airwise_notifications_meta_v1";

export const AQI_COOLDOWN_MS = 60 * 60 * 1000; // 60 minutes
export const WEATHER_COOLDOWN_MS = 180 * 60 * 1000; // 3 hours
const MAX_ENGINE_META_KEYS = 100;
const FORBIDDEN_META_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeNotificationEngineMeta(rawMeta) {
  if (!rawMeta || typeof rawMeta !== "object" || Array.isArray(rawMeta)) {
    return {};
  }

  const cleaned = {};
  for (const key of Object.getOwnPropertyNames(rawMeta)) {
    if (Object.keys(cleaned).length >= MAX_ENGINE_META_KEYS) break;
    if (FORBIDDEN_META_KEYS.has(key) || key.length > 120) continue;

    const val = rawMeta[key];
    if (key.startsWith("cooldown:")) {
      if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
        cleaned[key] = val;
      }
    } else if (key.startsWith("daily:") || key === "eco:lastDay") {
      if (typeof val === "string" && DATE_KEY_RE.test(val)) {
        cleaned[key] = val;
      }
    }
  }
  return cleaned;
}

export function getLocalDateKey(nowMs = Date.now()) {
  const date = new Date(nowMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function loadNotificationEngineMeta() {
  try {
    const raw = localStorage.getItem(NOTIFICATION_ENGINE_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return normalizeNotificationEngineMeta(parsed);
  } catch {
    return {};
  }
}

export function saveNotificationEngineMeta(meta) {
  try {
    const normalized = normalizeNotificationEngineMeta(meta);
    localStorage.setItem(
      NOTIFICATION_ENGINE_META_KEY,
      JSON.stringify(normalized)
    );
    return true;
  } catch {
    return false;
  }
}

function isSuppressedMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") return true;
  if (
    metadata.is_demo ||
    metadata.is_stale ||
    metadata.data_mode === "demonstration" ||
    metadata.data_mode === "stale" ||
    metadata.data_mode === "unavailable" ||
    metadata.data_type === "demonstration" ||
    metadata.data_type === "unavailable" ||
    metadata.freshness === "stale" ||
    metadata.freshness === "fallback" ||
    metadata.freshness === "unavailable"
  ) {
    return true;
  }

  return false;
}

function isEstimateMetadata(meta) {
  return Boolean(
    meta?.is_estimated ||
      meta?.data_mode === "estimated" ||
      meta?.data_type === "model_estimate"
  );
}

function getSourceDescriptor(aqiData) {
  const meta = aqiData?.metadata;
  if (isEstimateMetadata(meta)) {
    return `${meta?.source || "Open-Meteo CAMS"} model estimate`;
  }
  return meta?.source || "India CPCB";
}

function makeFingerprint(type, city, detailKey) {
  return `${type}:${String(city || "").toLowerCase()}:${detailKey}`;
}

function hasRecentDuplicate(existingNotifications, fingerprint, windowMs, nowMs) {
  return (existingNotifications || []).some(item => {
    if (!item || item.fingerprint !== fingerprint) return false;
    const createdMs = Date.parse(item.createdAt);
    return Number.isFinite(createdMs) && nowMs - createdMs < windowMs;
  });
}

function detectWeatherAdvisory(weatherData, temperatureUnit) {
  if (!weatherData || isSuppressedMetadata(weatherData.metadata)) {
    return null;
  }
  const tempC = weatherData.temperature_c;
  const wind = weatherData.wind_speed_kmh;
  const uv = weatherData.uv_index;
  const code = weatherData.weather_code;

  if (typeof code === "number" && code >= 95) {
    return {
      key: "thunderstorm",
      title: `Thunderstorm Advisory · ${weatherData.city}`,
      message: `${weatherData.condition} reported (${formatTemperature(tempC, temperatureUnit)}). Plan outdoor travel carefully.`
    };
  }
  if (typeof tempC === "number" && tempC >= 38) {
    return {
      key: "high-heat",
      title: `High Heat Advisory · ${weatherData.city}`,
      message: `High temperature of ${formatTemperature(tempC, temperatureUnit)}. Stay hydrated and avoid peak afternoon exertion.`
    };
  }
  if (typeof tempC === "number" && tempC <= 8) {
    return {
      key: "cold-advisory",
      title: `Cold Weather Advisory · ${weatherData.city}`,
      message: `Cool conditions at ${formatTemperature(tempC, temperatureUnit)}. Layer warmly for early morning outings.`
    };
  }
  if (typeof uv === "number" && uv >= 7) {
    return {
      key: "high-uv",
      title: `High UV Advisory · ${weatherData.city}`,
      message: `Elevated UV index (${uv}) at ${formatTemperature(tempC, temperatureUnit)}. Limit direct midday sun exposure.`
    };
  }
  if (typeof wind === "number" && wind >= 35) {
    return {
      key: "high-wind",
      title: `Strong Wind Advisory · ${weatherData.city}`,
      message: `Gusty winds at ${wind} km/h (${formatTemperature(tempC, temperatureUnit)}). Watch for airborne dust outdoors.`
    };
  }
  return null;
}

/**
 * Pure notification evaluation engine supporting threshold boundaries,
 * demo/stale suppression, cooldowns, deduplication, and daily-summary once-per-day checks.
 */
export function evaluateEnvironmentalNotifications({
  city,
  aqiData = null,
  weatherData = null,
  preferences,
  temperatureUnit = "celsius",
  existingNotifications = [],
  engineMeta = {},
  nowMs = Date.now(),
  createId = () => crypto.randomUUID()
}) {
  const generated = [];
  const nextMeta = { ...engineMeta };
  const todayKey = getLocalDateKey(nowMs);
  const cityKey = String(city || "Kolkata").toLowerCase();

  // 1. AQI Alert (strict > threshold; suppressed for demo, stale, or unavailable)
  if (
    preferences?.aqiAlerts &&
    aqiData &&
    aqiData.aqi_available &&
    typeof aqiData.aqi === "number" &&
    Number.isFinite(aqiData.aqi) &&
    !isSuppressedMetadata(aqiData.metadata)
  ) {
    const threshold = Number(preferences.alertThreshold);
    if (Number.isFinite(threshold) && aqiData.aqi > threshold) {
      const aqiFp = makeFingerprint("aqi", cityKey, `gt-${threshold}`);
      const lastSentAt = Number(nextMeta[`cooldown:${aqiFp}`] || 0);
      const inCooldown = nowMs - lastSentAt < AQI_COOLDOWN_MS;
      const isDup = hasRecentDuplicate(
        existingNotifications,
        aqiFp,
        AQI_COOLDOWN_MS,
        nowMs
      );

      if (!inCooldown && !isDup) {
        const sourceLabel = getSourceDescriptor(aqiData);
        generated.push({
          id: createId(),
          type: "aqi",
          title: `AQI Alert · ${aqiData.city}`,
          message: `Current ${aqiData.status} AQI (${aqiData.aqi}, ${aqiData.dominant_pollutant || "India CPCB"} · ${sourceLabel}) exceeds your alert threshold of ${threshold}.`,
          createdAt: new Date(nowMs).toISOString(),
          read: false,
          isDemo: false,
          isEstimated: isEstimateMetadata(aqiData.metadata),
          fingerprint: aqiFp
        });
        nextMeta[`cooldown:${aqiFp}`] = nowMs;
      }
    }
  }

  // 2. Daily Summary (at most once per calendar day per city; formatted in user's temperature unit)
  if (
    preferences?.dailySummary &&
    aqiData &&
    aqiData.aqi_available &&
    typeof aqiData.aqi === "number" &&
    !isSuppressedMetadata(aqiData.metadata)
  ) {
    const dailyKey = `daily:${cityKey}`;
    const dailyFp = makeFingerprint("summary", cityKey, todayKey);
    const alreadySentToday =
      nextMeta[dailyKey] === todayKey ||
      (existingNotifications || []).some(item => item?.fingerprint === dailyFp);

    if (!alreadySentToday) {
      const sourceLabel = getSourceDescriptor(aqiData);
      const tempText =
        weatherData && typeof weatherData.temperature_c === "number"
          ? ` Temperature: ${formatTemperature(weatherData.temperature_c, temperatureUnit)}.`
          : "";
      generated.push({
        id: createId(),
        type: "summary",
        title: `Daily Air Summary · ${aqiData.city}`,
        message: `Today's AQI is ${aqiData.aqi} (${aqiData.status}, ${sourceLabel}, dominant: ${aqiData.dominant_pollutant || "N/A"}).${tempText}`,
        createdAt: new Date(nowMs).toISOString(),
        read: false,
        isDemo: false,
        isEstimated: isEstimateMetadata(aqiData.metadata),
        fingerprint: dailyFp
      });
      nextMeta[dailyKey] = todayKey;
    }
  }

  // 3. Weather Alerts (suppressed for demo/stale; uses selected temperature unit)
  if (preferences?.weatherAlerts && weatherData) {
    const advisory = detectWeatherAdvisory(weatherData, temperatureUnit);
    if (advisory) {
      const weatherFp = makeFingerprint("weather", cityKey, advisory.key);
      const lastWeatherAt = Number(nextMeta[`cooldown:${weatherFp}`] || 0);
      const inCooldown = nowMs - lastWeatherAt < WEATHER_COOLDOWN_MS;
      const isDup = hasRecentDuplicate(
        existingNotifications,
        weatherFp,
        WEATHER_COOLDOWN_MS,
        nowMs
      );

      if (!inCooldown && !isDup) {
        generated.push({
          id: createId(),
          type: "weather",
          title: advisory.title,
          message: advisory.message,
          createdAt: new Date(nowMs).toISOString(),
          read: false,
          isDemo: false,
          isEstimated: isEstimateMetadata(weatherData.metadata),
          fingerprint: weatherFp
        });
        nextMeta[`cooldown:${weatherFp}`] = nowMs;
      }
    }
  }

  // 4. Eco Reminders (at most once per calendar day)
  if (preferences?.ecoReminders) {
    const ecoKey = "eco:lastDay";
    const ecoFp = makeFingerprint("eco", "global", todayKey);
    const alreadyReminded =
      nextMeta[ecoKey] === todayKey ||
      (existingNotifications || []).some(item => item?.fingerprint === ecoFp);

    if (!alreadyReminded) {
      generated.push({
        id: createId(),
        type: "eco",
        title: "Daily Eco Reminder",
        message:
          "Choosing metro, bus, cycling, or walking for short trips helps cut urban emissions and roadside exposure.",
        createdAt: new Date(nowMs).toISOString(),
        read: false,
        isDemo: false,
        fingerprint: ecoFp
      });
      nextMeta[ecoKey] = todayKey;
    }
  }

  return {
    generated,
    nextMeta
  };
}
