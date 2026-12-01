import {
  defaultSettings,
  availableCities,
  sensitivityOptions,
  activityOptions,
  themeOptions,
  temperatureOptions,
  alertThresholdOptions
} from "../data/settingsData.js";

export const SETTINGS_STORAGE_KEY = "airwise_settings_v1";

const VALID_THEMES = new Set(themeOptions.map(item => item.id));
const VALID_TEMPERATURE_UNITS = new Set(temperatureOptions.map(item => item.id));
const VALID_SENSITIVITIES = new Set(sensitivityOptions.map(item => item.id));
const VALID_ACTIVITIES = new Set(activityOptions.map(item => item.id));
const VALID_THRESHOLDS = alertThresholdOptions.map(item => item.value);

const CITY_LOOKUP = new Map(
  availableCities.map(city => [city.name.toLowerCase(), city])
);
CITY_LOOKUP.set("bangalore", CITY_LOOKUP.get("bengaluru"));
CITY_LOOKUP.set("calcutta", CITY_LOOKUP.get("kolkata"));
CITY_LOOKUP.set("bombay", CITY_LOOKUP.get("mumbai"));
CITY_LOOKUP.set("madras", CITY_LOOKUP.get("chennai"));
CITY_LOOKUP.set("poona", CITY_LOOKUP.get("pune"));

function sanitizeText(value, maxLen) {
  if (typeof value !== "string") return "";
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127 || ch === "<" || ch === ">") {
      continue;
    }
    out += ch;
  }
  return out.trim().slice(0, maxLen);
}

export function getDefaultSettings() {
  return structuredClone(defaultSettings);
}

function isValidObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function normalizeAlertThreshold(rawValue) {
  const num = Number(rawValue);
  if (!Number.isFinite(num)) {
    return defaultSettings.notifications.alertThreshold;
  }
  if (VALID_THRESHOLDS.includes(num)) {
    return num;
  }
  // Safely migrate outdated numeric threshold (e.g., 150 or 250) to nearest supported bracket
  let nearest = VALID_THRESHOLDS[0];
  let bestDiff = Math.abs(num - nearest);
  for (const candidate of VALID_THRESHOLDS) {
    const diff = Math.abs(num - candidate);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = candidate;
    }
  }
  return nearest;
}

function normalizeCityRecord(rawCity) {
  if (typeof rawCity !== "string") return null;
  const cleaned = rawCity.trim().toLowerCase();
  return CITY_LOOKUP.get(cleaned) || null;
}

export function normalizeSettings(stored) {
  const defaults = getDefaultSettings();
  if (!isValidObject(stored)) {
    return defaults;
  }

  const storedProfile = isValidObject(stored.profile) ? stored.profile : {};
  const storedLocation = isValidObject(stored.location) ? stored.location : {};
  const storedHealth = isValidObject(stored.health) ? stored.health : {};
  const storedNotifications = isValidObject(stored.notifications)
    ? stored.notifications
    : {};
  const storedAppearance = isValidObject(stored.appearance)
    ? stored.appearance
    : {};

  const matchedCity = normalizeCityRecord(storedLocation.city);

  return {
    profile: {
      name: sanitizeText(storedProfile.name, 60),
      email: sanitizeText(storedProfile.email, 254)
    },
    location: {
      city: matchedCity ? matchedCity.name : defaults.location.city,
      country: matchedCity ? matchedCity.country : defaults.location.country,
      useCurrentLocation:
        typeof storedLocation.useCurrentLocation === "boolean"
          ? storedLocation.useCurrentLocation
          : defaults.location.useCurrentLocation
    },
    health: {
      sensitivity: VALID_SENSITIVITIES.has(storedHealth.sensitivity)
        ? storedHealth.sensitivity
        : defaults.health.sensitivity,
      outdoorActivity: VALID_ACTIVITIES.has(storedHealth.outdoorActivity)
        ? storedHealth.outdoorActivity
        : defaults.health.outdoorActivity,
      sensitiveGroup:
        typeof storedHealth.sensitiveGroup === "boolean"
          ? storedHealth.sensitiveGroup
          : defaults.health.sensitiveGroup
    },
    notifications: {
      aqiAlerts:
        typeof storedNotifications.aqiAlerts === "boolean"
          ? storedNotifications.aqiAlerts
          : defaults.notifications.aqiAlerts,
      dailySummary:
        typeof storedNotifications.dailySummary === "boolean"
          ? storedNotifications.dailySummary
          : defaults.notifications.dailySummary,
      weatherAlerts:
        typeof storedNotifications.weatherAlerts === "boolean"
          ? storedNotifications.weatherAlerts
          : defaults.notifications.weatherAlerts,
      ecoReminders:
        typeof storedNotifications.ecoReminders === "boolean"
          ? storedNotifications.ecoReminders
          : defaults.notifications.ecoReminders,
      alertThreshold: normalizeAlertThreshold(storedNotifications.alertThreshold)
    },
    appearance: {
      theme: VALID_THEMES.has(storedAppearance.theme)
        ? storedAppearance.theme
        : defaults.appearance.theme,
      temperatureUnit: VALID_TEMPERATURE_UNITS.has(storedAppearance.temperatureUnit)
        ? storedAppearance.temperatureUnit
        : defaults.appearance.temperatureUnit,
      reducedMotion:
        typeof storedAppearance.reducedMotion === "boolean"
          ? storedAppearance.reducedMotion
          : defaults.appearance.reducedMotion
    }
  };
}

export function loadSettings() {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!stored) {
      return getDefaultSettings();
    }
    const parsed = JSON.parse(stored);
    return normalizeSettings(parsed);
  } catch {
    return getDefaultSettings();
  }
}

export function saveSettings(settings) {
  try {
    const normalized = normalizeSettings(settings);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function resetSettings() {
  const settings = getDefaultSettings();
  return {
    settings,
    success: saveSettings(settings)
  };
}

export function updateSetting(settings, category, key, value) {
  if (
    !Object.hasOwn(defaultSettings, category) ||
    !Object.hasOwn(defaultSettings[category], key)
  ) {
    return settings;
  }

  if (typeof value !== typeof defaultSettings[category][key]) {
    return settings;
  }

  if (typeof value === "number" && !Number.isFinite(value)) {
    return settings;
  }

  const candidate = {
    ...settings,
    [category]: {
      ...settings[category],
      [key]: value
    }
  };

  if (category === "location" && key === "city") {
    const matched = normalizeCityRecord(value);
    if (!matched) {
      return settings;
    }
    candidate.location.city = matched.name;
    candidate.location.country = matched.country;
  }

  if (category === "appearance" && key === "theme" && !VALID_THEMES.has(value)) {
    return settings;
  }

  if (
    category === "appearance" &&
    key === "temperatureUnit" &&
    !VALID_TEMPERATURE_UNITS.has(value)
  ) {
    return settings;
  }

  if (category === "health" && key === "sensitivity" && !VALID_SENSITIVITIES.has(value)) {
    return settings;
  }

  if (category === "health" && key === "outdoorActivity" && !VALID_ACTIVITIES.has(value)) {
    return settings;
  }

  if (category === "notifications" && key === "alertThreshold") {
    if (!VALID_THRESHOLDS.includes(value)) {
      return settings;
    }
  }

  if (category === "profile") {
    const maxLen = key === "email" ? 254 : 60;
    candidate.profile[key] = sanitizeText(value, maxLen);
  }

  return candidate;
}
