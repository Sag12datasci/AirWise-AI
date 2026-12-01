import test from "node:test";
import assert from "node:assert/strict";

import {
  celsiusToFahrenheit,
  convertTemperature,
  formatTemperature
} from "../src/utils/temperature.js";
import {
  normalizeSettings,
  updateSetting,
  getDefaultSettings
} from "../src/utils/settingsStorage.js";
import {
  resolveTheme,
  applyThemeToDocument,
  subscribeToSystemTheme
} from "../src/utils/theme.js";
import {
  matchSupportedCityFromCoords,
  requestBrowserCity
} from "../src/utils/geolocation.js";
import {
  evaluateEnvironmentalNotifications,
  AQI_COOLDOWN_MS
} from "../src/utils/notificationEngine.js";
import {
  validateBackupPayload,
  importApplicationData,
  buildExportBackup
} from "../src/utils/dataManagement.js";
import { buildChatRequestPayload } from "../src/services/assistantService.js";
import { buildPersonalizedHealthNote } from "../src/utils/healthGuidance.js";

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    keys() {
      return Array.from(store.keys());
    },
    snapshot() {
      return Object.fromEntries(store.entries());
    }
  };
}

test("temperature conversion and formatting avoids repeated conversion and handles null", () => {
  assert.equal(celsiusToFahrenheit(0), 32);
  assert.equal(celsiusToFahrenheit(25), 77);
  assert.equal(convertTemperature(26, "celsius"), 26);
  assert.equal(convertTemperature(26, "fahrenheit"), 78.8);
  // Switching back to celsius from underlying 26°C does not double-convert
  assert.equal(formatTemperature(26, "fahrenheit"), "78.8°F");
  assert.equal(formatTemperature(26, "celsius"), "26°C");
  assert.equal(formatTemperature(null, "fahrenheit"), "Unavailable");
  assert.equal(formatTemperature(Number.NaN, "celsius"), "Unavailable");
});

test("settings normalization migrates invalid/outdated values while preserving valid fields", () => {
  const normalized = normalizeSettings({
    profile: { name: "  Asha <script> ", email: "asha@example.com" },
    location: { city: "Bangalore", country: "Wrong", useCurrentLocation: true },
    health: { sensitivity: "invalid", outdoorActivity: "high", sensitiveGroup: true },
    notifications: {
      aqiAlerts: true,
      dailySummary: "bad-bool",
      alertThreshold: 195
    },
    appearance: {
      theme: "neon",
      temperatureUnit: "fahrenheit",
      reducedMotion: true
    }
  });

  assert.equal(normalized.profile.name, "Asha script");
  assert.equal(normalized.location.city, "Bengaluru");
  assert.equal(normalized.location.country, "India");
  assert.equal(normalized.health.sensitivity, "general");
  assert.equal(normalized.health.outdoorActivity, "high");
  assert.equal(normalized.health.sensitiveGroup, true);
  assert.equal(normalized.notifications.dailySummary, false);
  assert.equal(normalized.notifications.alertThreshold, 200);
  assert.equal(normalized.appearance.theme, "light");
  assert.equal(normalized.appearance.temperatureUnit, "fahrenheit");
  assert.equal(normalized.appearance.reducedMotion, true);

  // updateSetting rejects unsupported values
  const defaults = getDefaultSettings();
  assert.equal(updateSetting(defaults, "appearance", "theme", "invalid"), defaults);
  assert.equal(updateSetting(defaults, "location", "city", "Atlantis"), defaults);
  assert.equal(updateSetting(defaults, "notifications", "alertThreshold", 999), defaults);
});

test("theme selection, system theme synchronization, and reduced motion behavior", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");

  const fakeDoc = { documentElement: { dataset: {}, style: {} } };
  const resolved = applyThemeToDocument("system", {
    systemPrefersDark: true,
    reducedMotion: true,
    doc: fakeDoc
  });
  assert.equal(resolved, "dark");
  assert.equal(fakeDoc.documentElement.dataset.theme, "dark");
  assert.equal(fakeDoc.documentElement.dataset.themePreference, "system");
  assert.equal(fakeDoc.documentElement.dataset.reducedMotion, "true");
  assert.equal(fakeDoc.documentElement.style.colorScheme, "dark");

  let registeredListener = null;
  let removedListener = null;
  const fakeWin = {
    matchMedia() {
      return {
        matches: false,
        addEventListener(evt, fn) {
          if (evt === "change") registeredListener = fn;
        },
        removeEventListener(evt, fn) {
          if (evt === "change") removedListener = fn;
        }
      };
    }
  };

  let observed = null;
  const unsubscribe = subscribeToSystemTheme(val => {
    observed = val;
  }, fakeWin);
  assert.ok(registeredListener);
  registeredListener({ matches: true });
  assert.equal(observed, true);
  unsubscribe();
  assert.equal(removedListener, registeredListener);
});

test("location detection handles permission denial, timeout, matched city, and unsupported regions", async () => {
  const kolkataMatch = matchSupportedCityFromCoords(22.58, 88.37);
  assert.equal(kolkataMatch.matched, true);
  assert.equal(kolkataMatch.city.name, "Kolkata");

  const londonMatch = matchSupportedCityFromCoords(51.5072, -0.1276);
  assert.equal(londonMatch.matched, false);
  assert.equal(londonMatch.city, null);

  const denied = await requestBrowserCity({
    geolocation: {
      getCurrentPosition(_ok, err) {
        err({ code: 1 });
      }
    }
  });
  assert.equal(denied.status, "permission_denied");

  const timedOut = await requestBrowserCity({
    geolocation: {
      getCurrentPosition(_ok, err) {
        err({ code: 3 });
      }
    }
  });
  assert.equal(timedOut.status, "timeout");

  const unsupported = await requestBrowserCity({
    geolocation: {
      getCurrentPosition(ok) {
        ok({ coords: { latitude: 51.5072, longitude: -0.1276 } });
      }
    }
  });
  assert.equal(unsupported.status, "unsupported_region");
  assert.equal(unsupported.city, null);
});

test("notification engine enforces threshold boundaries, cooldown, deduplication, daily limit, and demo/stale suppression", () => {
  const basePrefs = {
    aqiAlerts: true,
    dailySummary: true,
    weatherAlerts: true,
    ecoReminders: true,
    alertThreshold: 200
  };
  const liveMeta = { is_demo: false, is_stale: false, data_mode: "estimated" };
  const t0 = Date.UTC(2026, 10, 28, 10, 0, 0);

  // Boundary: AQI === 200 does NOT trigger alert (> 200 required)
  const atBoundary = evaluateEnvironmentalNotifications({
    city: "Delhi",
    aqiData: {
      city: "Delhi",
      aqi: 200,
      aqi_available: true,
      status: "Moderate",
      dominant_pollutant: "PM2.5",
      metadata: liveMeta
    },
    weatherData: {
      city: "Delhi",
      temperature_c: 40,
      wind_speed_kmh: 10,
      uv_index: 5,
      condition: "Hot",
      metadata: liveMeta
    },
    preferences: basePrefs,
    temperatureUnit: "fahrenheit",
    nowMs: t0,
    createId: () => "id-1"
  });
  assert.equal(atBoundary.generated.some(n => n.type === "aqi"), false);
  assert.equal(atBoundary.generated.some(n => n.type === "summary"), true);
  assert.equal(atBoundary.generated.some(n => n.type === "weather"), true);
  const weatherMsg = atBoundary.generated.find(n => n.type === "weather").message;
  assert.match(weatherMsg, /104°F/);

  // Above threshold (201 > 200) triggers AQI alert
  const above = evaluateEnvironmentalNotifications({
    city: "Delhi",
    aqiData: {
      city: "Delhi",
      aqi: 201,
      aqi_available: true,
      status: "Poor",
      dominant_pollutant: "PM2.5",
      metadata: liveMeta
    },
    weatherData: null,
    preferences: { ...basePrefs, dailySummary: false, weatherAlerts: false, ecoReminders: false },
    existingNotifications: atBoundary.generated,
    engineMeta: atBoundary.nextMeta,
    nowMs: t0 + 1000,
    createId: () => "id-2"
  });
  assert.equal(above.generated.length, 1);
  assert.equal(above.generated[0].type, "aqi");

  // Cooldown & deduplication suppress repeat AQI alert within 60 minutes
  const duringCooldown = evaluateEnvironmentalNotifications({
    city: "Delhi",
    aqiData: {
      city: "Delhi",
      aqi: 245,
      aqi_available: true,
      status: "Poor",
      dominant_pollutant: "PM2.5",
      metadata: liveMeta
    },
    preferences: { ...basePrefs, dailySummary: false, weatherAlerts: false, ecoReminders: false },
    existingNotifications: above.generated,
    engineMeta: above.nextMeta,
    nowMs: t0 + AQI_COOLDOWN_MS - 5000,
    createId: () => "id-3"
  });
  assert.equal(duringCooldown.generated.length, 0);

  // Daily summary does not duplicate on same calendar day
  const sameDaySummary = evaluateEnvironmentalNotifications({
    city: "Delhi",
    aqiData: {
      city: "Delhi",
      aqi: 150,
      aqi_available: true,
      status: "Moderate",
      dominant_pollutant: "PM2.5",
      metadata: liveMeta
    },
    preferences: { ...basePrefs, aqiAlerts: false, weatherAlerts: false, ecoReminders: false },
    existingNotifications: atBoundary.generated,
    engineMeta: atBoundary.nextMeta,
    nowMs: t0 + 30000,
    createId: () => "id-4"
  });
  assert.equal(sameDaySummary.generated.length, 0);

  // Demo and stale data suppress live AQI and weather alerts
  for (const suppressedMeta of [
    { is_demo: true, is_stale: false, data_mode: "demonstration" },
    { is_demo: false, is_stale: true, data_mode: "stale" }
  ]) {
    const suppressed = evaluateEnvironmentalNotifications({
      city: "Kolkata",
      aqiData: {
        city: "Kolkata",
        aqi: 450,
        aqi_available: true,
        status: "Severe",
        metadata: suppressedMeta
      },
      weatherData: {
        city: "Kolkata",
        temperature_c: 42,
        metadata: suppressedMeta
      },
      preferences: { ...basePrefs, ecoReminders: false },
      nowMs: t0,
      createId: () => "id-suppressed"
    });
    assert.equal(suppressed.generated.length, 0);
  }
});

test("health preference consent minimization and backup import validation/rollback", () => {
  const withoutConsent = buildChatRequestPayload({
    message: "Should I jog?",
    city: "Kolkata",
    preferencesConsent: false,
    healthPreferences: { sensitivity: "high", outdoorActivity: "low", sensitiveGroup: true },
    temperatureUnit: "fahrenheit"
  });
  assert.equal(withoutConsent.preferences_consent, false);
  assert.equal(withoutConsent.sensitivity, undefined);
  assert.equal(withoutConsent.temperature_unit, "fahrenheit");

  const withConsent = buildChatRequestPayload({
    message: "Should I jog?",
    city: "Kolkata",
    preferencesConsent: true,
    healthPreferences: { sensitivity: "high", outdoorActivity: "low", sensitiveGroup: true }
  });
  assert.equal(withConsent.preferences_consent, true);
  assert.equal(withConsent.sensitivity, "high");
  assert.equal(withConsent.sensitive_group, true);

  // Reject malformed, prototype-polluting, HTML-containing, and arbitrary-key backups
  assert.equal(validateBackupPayload("not-json").valid, false);
  assert.equal(
    validateBackupPayload(
      '{"application":"AirWise AI","data":{"__proto__":{"polluted":true}}}'
    ).valid,
    false
  );
  assert.equal(
    validateBackupPayload(
      JSON.stringify({
        application: "AirWise AI",
        data: { arbitrary_foreign_key: { secret: 1 } }
      })
    ).valid,
    false
  );
  assert.equal(
    validateBackupPayload(
      JSON.stringify({
        application: "AirWise AI",
        data: {
          airwise_settings_v1: {
            profile: { name: "<script>alert(1)</script>" }
          }
        }
      })
    ).valid,
    false
  );

  // Valid export excludes consent, and import resets consent to false
  const storage = createMemoryStorage({
    airwise_settings_v1: JSON.stringify(getDefaultSettings()),
    airwise_ai_consent_v1: "true"
  });
  const exported = buildExportBackup(storage);
  assert.equal(Object.hasOwn(exported.data, "airwise_ai_consent_v1"), false);

  const importRes = importApplicationData(JSON.stringify(exported), storage);
  assert.equal(importRes.success, true);
  assert.equal(storage.getItem("airwise_ai_consent_v1"), "false");

  // Partial write failure rolls back existing data intact
  const originalSettings = JSON.stringify({
    ...getDefaultSettings(),
    location: { city: "Delhi", country: "India", useCurrentLocation: false }
  });
  let writeCount = 0;
  const failingStorage = {
    store: new Map([
      ["airwise_settings_v1", originalSettings],
      ["airwise_planner_v1", JSON.stringify([])]
    ]),
    getItem(k) {
      return this.store.has(k) ? this.store.get(k) : null;
    },
    setItem(k, v) {
      writeCount += 1;
      if (writeCount === 2) {
        throw new Error("QuotaExceededError");
      }
      this.store.set(k, v);
    },
    removeItem(k) {
      this.store.delete(k);
    }
  };
  const twoKeyBackup = JSON.stringify({
    application: "AirWise AI",
    data: {
      airwise_settings_v1: getDefaultSettings(),
      airwise_planner_v1: [
        { id: "p1", title: "Walk", type: "walking", time: "07:00", duration: 30, completed: false }
      ]
    }
  });
  const failedImport = importApplicationData(twoKeyBackup, failingStorage);
  assert.equal(failedImport.success, false);
  assert.equal(failedImport.rolledBack, true);
  assert.equal(failingStorage.getItem("airwise_settings_v1"), originalSettings);
});

test("health guidance personalizes advice conservatively without diagnosis", () => {
  const noteHigh = buildPersonalizedHealthNote({
    aqi: 140,
    sensitivity: "high",
    sensitiveGroup: true
  });
  assert.match(noteHigh, /high sensitivity, sensitive group/);
  assert.equal(
    buildPersonalizedHealthNote({ aqi: 30, sensitivity: "general" }),
    null
  );
});
